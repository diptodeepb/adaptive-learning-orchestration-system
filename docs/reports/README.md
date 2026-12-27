# Benchmark Reports & Raw Data

All offline benchmark outputs produced by `scripts/eval/benchmark_models.py` are stored here:

- `summaries/` — human-readable Markdown summary tables (`EXP-*.md`).
- `data/` — full reproducible JSON records including per-learner rows and run metadata (`EXP-*.json`).

## Archived Runs

| Run ID | Date (UTC) | Scope | Sample | Seed | Threshold | Uncertainty Method | Summary | Raw Data |
| --- | --- | --- | ---: | ---: | ---: | --- | --- | --- |
| `EXP-20261227-075400` | `2026-12-27` | `open-mistral-nemo`, `gpt-oss-120b`, `gpt-oss-20b` *(archived only)* | 8 (4 tiers × 2) | `42` | `70%` | `1 - mastery` (pre-Beta) | [MD](summaries/EXP-20261227-075400.md) | [JSON](data/EXP-20261227-075400.json) |
| `EXP-20261227-084601` | `2026-12-27` | `qwen3.8-27b` *(archived only)* | 8 (4 tiers × 2) | `42` | `70%` | `1 - mastery` (pre-Beta) | [MD](summaries/EXP-20261227-084601.md) | [JSON](data/EXP-20261227-084601.json) |
| `EXP-20261227-084718` | `2026-12-27` | `ministral-14b-latest` *(archived only)* | 8 (4 tiers × 2) | `42` | `70%` | `1 - mastery` (pre-Beta) | [MD](summaries/EXP-20261227-084718.md) | [JSON](data/EXP-20261227-084718.json) |
| `EXP-BETA-UNC-01-GROQ` | `2026-12-27` | `qwen3.8-27b`, `gpt-oss-20b`, `gpt-oss-120b` *(36 rows in DB)* | 12 (4 tiers × 3) | `42` | `70%` | `beta_posterior_std` | [MD](summaries/EXP-BETA-UNC-01-GROQ.md) | [JSON](data/EXP-BETA-UNC-01-GROQ.json) |
| `EXP-BETA-UNC-01-MISTRAL` | `2026-12-27` | `ministral-14b-latest` *(12 rows in DB)* | 12 (4 tiers × 3) | `42` | `70%` | `beta_posterior_std` | [MD](summaries/EXP-BETA-UNC-01-MISTRAL.md) | [JSON](data/EXP-BETA-UNC-01-MISTRAL.json) |

> **Note:** All archived runs above executed in isolated mode (`fallback = OFF`) with `seed = 42`. The three pre-Beta `EXP-20261227-*` pilot runs were removed from Supabase so the live **Benchmark** view reflects strictly the `48` `beta_posterior_std` rows (`12` per active model), while remaining permanently archived here for reference and ablation write-ups.

## Re-generating / Adding Runs

Running `scripts/eval/benchmark_models.py` automatically writes new files directly into `docs/reports/data/` and `docs/reports/summaries/`. Pass `--save-db` to also persist rows into Supabase `public.model_evaluations` (`source = 'benchmark'`).
