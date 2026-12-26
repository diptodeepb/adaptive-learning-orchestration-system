# Dataset & Storage Schema

## 1. Source Dataset

- **Dataset:** EDNet (`mgor/EDNet`, `kt1` configuration) via Hugging Face `datasets`.
- **Ingestion script:** `scripts/dataset/ingest_to_supabase.py` (pure Python streaming + idempotent batched `upsert` on `subject_id`, zero DuckDB/Pandas dependency at runtime).
- **Two supported sources:**
  1. `hf_repo` — loads pre-aggregated rows from `HF_TARGET_REPO` (requires `HF_TOKEN`).
  2. `ednet` — streams `mgor/EDNet` (`kt1`) directly (`--limit 50000` default, `--limit 0` for full stream).

## 2. Aggregation Logic

For each student (`subject_id`) in streaming mode:

- `total_questions` — count of interactions observed.
- `correct_answers` — count of interactions where `is_correct` is truthy (`1`, `true`, `yes`, `t`, or boolean `True`).
- `mastery_score` — `round(correct_answers / total_questions, 4)` clamped to `[0.0, 1.0]`.
- `last_question_id` — lexicographically maximum `question_id` seen (note limitation below).

At query time (`apps/api/data_service.py`):
- `uncertainty` is derived as `round(1.0 - mastery_score, 2)`.
- `concept_id` is `last_question_id` (or `"unknown"` if null/empty).

## 3. Supabase Postgres Schema

### `public.learner_states` (`20261225000000_init_alos.sql`)
- `subject_id text primary key`
- `total_questions integer not null default 0 check (total_questions >= 0)`
- `correct_answers integer not null default 0 check (correct_answers >= 0)`
- `mastery_score double precision not null default 0.0 check (mastery_score >= 0.0 and mastery_score <= 1.0)`
- `last_question_id text not null default 'unknown'`
- `updated_at timestamptz not null default now()`
- Indexed on `mastery_score` (`idx_learner_states_mastery`).

### `public.session_logs` (`20261225000000_init_alos.sql`)
- `id bigint generated always as identity primary key`
- `created_at timestamptz not null default now()`
- `time text not null`, `tag text not null`, `type text not null`, `text text not null`
- `session_id text not null`, `session_token_hash text`
- Indexed on `created_at desc`, `session_id`, and `session_token_hash`.

### SQL RPC Functions (`service_role` execute only)
| Migration | Function | Purpose |
| --- | --- | --- |
| `20261225000000_init_alos.sql` | `get_random_learner_id()` | Uniform random `subject_id` without hitting the 1,000-row Data API cap |
| `20261225000000_init_alos.sql` | `get_analytics_summary()` | Server-side totals, averages, and cohort counts (`>= 0.8`, `0.5–0.8`, `< 0.5`) |
| `20261226000000_subject_id_constraints.sql` | `get_subject_id_max_length()` | Returns `coalesce(max(char_length(subject_id)), 12)::integer` for live Student ID validation |

## 4. Known Data & Modeling Limitations

1. **Proxy uncertainty (`1 - mastery`):** High mastery implies low uncertainty even for students with very few answered questions (e.g., `1/1` correct yields `mastery = 1.0, uncertainty = 0.0`). Future work should incorporate `total_questions` (e.g., Beta posterior variance or standard error) or Bayesian Knowledge Tracing (BKT).
2. **Question ordering in streaming aggregation:** `last_question_id` currently uses string comparison (`question_id > entry[2]`) rather than interaction timestamp, so it reflects the highest sorted ID rather than necessarily the most recent interaction.
3. **Static snapshot:** `learner_states` is pre-aggregated offline; the `DIAGNOSTICS` log message (*"Student knowledge graph updated..."*) represents session-level telemetry and does not mutate `public.learner_states` rows in Postgres.
4. **Cohort analytics granularity:** `get_analytics_summary()` exposes 3 coarse mastery buckets; exact distribution shape (skew, peaks, outliers) requires a histogram RPC (see [evaluation.md](evaluation.md)).
