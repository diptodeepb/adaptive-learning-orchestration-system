# Evaluation Protocol & Metrics

Initial **isolated 4-tier pilot benchmarks** (`n = 8` pre-Beta and `n = 12` Beta-uncertainty, `seed = 42`, `fallback = OFF`) are archived in [../reports/](../reports/README.md). This document tracks both measured runs and planned experiments.

## 1. Tracked Metrics

| Category | Metric | Source / Signal |
| --- | --- | --- |
| **Agreement & Conflict** | Semantic agreement rate | Fraction of runs where `knowledge_agent` and `pedagogical_agent` share the same canonical intent (`LEARN ≈ REMEDIATE`, `PRACTICE ≈ REVISE`, `CHALLENGE ≈ ADVANCE`) |
| | Exact agreement rate | Raw string-match rate logged in archived JSON reports (for transparency alongside semantic intent) |
| | Threshold filter rate | Counts of `BELOW_CONFIDENCE_THRESHOLD`, `PASSED_FILTERED`, `RESOLVED_FILTERED` |
| | Safe fallback rate | Fraction of decisions ending in `ASSESS` due to threshold or gateway failure |
| **LLM Reliability** | Primary model success rate | `actual_model == requested_model` and `used_fallback == false` |
| | Fallback rate | Fraction of runs involving cross-model failover or heuristic fallback |
| | Heuristic fallback count | Runs where `actual_model == "heuristic-fallback"` |
| | Validation pass rate | Runs reaching `PASSED`, `PASSED_FILTERED`, `RESOLVED_BY_ORCHESTRATOR`, or `RESOLVED_FILTERED` |
| **Efficiency** | Per-model inference latency (p50 / p95 / avg) | Timed around LLM calls inside `ai/llm_gateway.py` (excluding benchmark retry/pacing sleeps) |
| **Pedagogical Alignment** | Rule accuracy | Share of LLM proposals satisfying the stated mastery/uncertainty rubric (`ai/metrics.py`) |
| | Average confidence | Mean proposal confidence returned by the model (`[0.0, 1.0]` backend, `%` frontend) |

## 2. Archived Pilot Results (`n = 8`, Pre-Beta Uncertainty)

Runs: [EXP-20261227-075400](../reports/summaries/EXP-20261227-075400.md), [EXP-20261227-084601](../reports/summaries/EXP-20261227-084601.md), and [EXP-20261227-084718](../reports/summaries/EXP-20261227-084718.md).

- **Conditions:** 4 rubric tiers (`assess < 30%`, `learn 30–39%`, `practice 40–79%`, `challenge >= 80%`), `2` learners per tier (`seed = 42`), confidence threshold `70%`, `disable_fallback = True`, `uncertainty = 1 - mastery` (recorded prior to the Beta(1, 1) posterior update).
- **Reliability:** All 5 models achieved `100.0%` Primary Success, `100.0%` Validation Pass, `0.0%` Fallback, and `0` Heuristic fallbacks.

| Model | Runs | Rule Acc | Avg Conf | Exact Agreement | Retries | p50 | p95 | Status |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `groq/qwen/qwen3.8-27b` | 8 | `100.0%` | `95.0%` | `25.0%` | 0 | `478.5 ms` | `1004.9 ms` | Active (`Default`) |
| `groq/openai/gpt-oss-20b` | 8 | `100.0%` | `90.0%` | `62.5%` | 1 | `831.6 ms` | `1747.8 ms` | Active (`Fast`) |
| `groq/openai/gpt-oss-120b` | 8 | `100.0%` | `90.8%` | `25.0%` | 0 | `1740.0 ms` | `5391.6 ms` | Active (`Capable`) |
| `mistral/ministral-14b-latest` | 8 | `100.0%` | `95.6%` | `50.0%` | 0 | `1335.6 ms` | `2335.9 ms` | Active (`Balanced`) |
| `mistral/open-mistral-nemo` | 8 | `75.0%` | `93.8%` | `87.5%` | 14 | `1189.6 ms` | `5612.9 ms` | Retired |

**Key factual observations from the pilot (archived on disk only — removed from live Supabase Benchmark view):**
- On the 8-learner sample, the 4 active models matched the rubric on every case (`8/8`); `open-mistral-nemo` predicted `LEARN` rather than `ASSESS` on the two `assess` cases (`mastery = 20%`, `25%`), yielding `100.0%` semantic agreement (`8/8`) alongside `75.0%` rule accuracy (`6/8`)—an empirical example that high agreement with a mastery-only rule agent does not imply high accuracy on sparse cases.
- Lower exact agreement on `qwen3.8-27b` (`25.0%`) and `gpt-oss-120b` (`25.0%`) stemmed from selecting rubric-permitted synonyms (`REMEDIATE` for `LEARN`, `ADVANCE` for `CHALLENGE`) while `knowledge_agent` emits only `LEARN`, `PRACTICE`, and `CHALLENGE`. Canonical equivalence mapping was subsequently added in `ai/orchestrator.py`.
- `n = 8` is a small pilot sample; larger stratified runs are required before drawing statistically strong comparative claims.

## 3. Beta-Posterior Uncertainty Benchmark (`n = 12`, 48 Rows in Supabase)

Runs: [EXP-BETA-UNC-01-GROQ](../reports/summaries/EXP-BETA-UNC-01-GROQ.md) (36 rows) and [EXP-BETA-UNC-01-MISTRAL](../reports/summaries/EXP-BETA-UNC-01-MISTRAL.md) (12 rows).

- **Conditions:** 4 rubric tiers (`assess`: `uncertainty > 70%`, `learn`: `mastery < 40%`, `practice`: `40–79%`, `challenge`: `>= 80%`), `3` learners per tier (`seed = 42`, same 12 learners across all 4 models), confidence threshold `70%`, `disable_fallback = True`, `uncertainty_method = beta_posterior_std`.
- **Reliability:** All 4 active models achieved `100.0%` Primary Success, `100.0%` Validation Pass, `0.0%` Fallback, and `0` Heuristic fallbacks.

| Model | Runs | Rule Acc | Avg Conf | Semantic Agreement | Exact Agreement | Retries | p50 | p95 | Notes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `groq/qwen/qwen3.8-27b` | 12 | `100.0%` | `93.8%` | `75.0%` | `41.7%` | 0 | `712.0 ms` | `1045.1 ms` | Fastest median & tail latency; zero retries |
| `groq/openai/gpt-oss-120b` | 12 | `100.0%` | `91.8%` | `75.0%` | `41.7%` | 0 | `838.2 ms` | `1677.6 ms` | Zero retries; `12/12` rule match |
| `groq/openai/gpt-oss-20b` | 12 | `100.0%` | `90.0%` | `75.0%` | `66.7%` | 5 | `878.5 ms` | `1246.5 ms` | Highest exact-string agreement; `5` retries at `2.5s` pacing |
| `mistral/ministral-14b-latest` | 12 | `91.7%` | `95.0%` | `66.7%` | `50.0%` | 0 | `1429.1 ms` | `2060.1 ms` | Zero retries at `31s` pacing; `11/12` rule match |

**Observed details from `EXP-BETA-UNC-01`:**
- Because `knowledge_agent` intentionally remains mastery-only (ignoring uncertainty) and `3/12` (`25%`) learners are sparse high-uncertainty cases (`uncertainty > 70%`), **`75.0%` (`9/12`) is the expected semantic agreement ceiling** when the LLM correctly escalates all 3 sparse cases to `ASSESS`. All three Groq models hit that exact ceiling.
- All 4 models correctly chose `ASSESS` on all three sparse `assess` learners, including the high-mastery sparse case (`mastery = 100%`, `uncertainty = 82%`) and both `mastery = 50%`, `uncertainty = 77%` cases, resolving conflicts with `knowledge_agent` to `ASSESS`.
- Canonical action equivalence in `deterministic_validator` resolved synonymous pairs (such as `LEARN` vs `REMEDIATE`) directly as `PASSED` without invoking `orchestrate_conflict`.
- `mistral/ministral-14b-latest` predicted `PRACTICE` (`confidence = 95%`) on learner `[11/12]` (`mastery = 86%`, `uncertainty = 46%`), where the rubric specifies `ADVANCE` or `CHALLENGE`; the conflict step selected `PRACTICE`.
- Sample size (`n = 12` per model) remains exploratory; larger held-out evaluations are recommended before drawing strong generalization conclusions.

## 4. Experiment Matrix

| Run ID | Models | Uncertainty Method | Threshold | Sample Size | Status |
| --- | --- | --- | --- | --- | --- |
| `EXP-BETA-UNC-01-GROQ` | `qwen3.8-27b`, `gpt-oss-20b`, `gpt-oss-120b` | `beta_posterior_std` | `70%` | 12 (4 × 3, `seed=42`) | Completed (36 rows in DB) |
| `EXP-BETA-UNC-01-MISTRAL` | `ministral-14b-latest` | `beta_posterior_std` | `70%` | 12 (4 × 3, `seed=42`) | Completed (12 rows in DB) |
| `EXP-THRESH-90` | Active 4-model roster | `beta_posterior_std` | `90%` | 12+ | *Pending* |

## 5. Recommended Analytics & Data Enhancements

- **Mastery distribution histogram:** The **Analytics → Dataset** radar chart plots compositional cohort shares alongside global accuracy and volume scalars. Adding a 10-bin histogram RPC (`get_mastery_histogram()`) over `public.learner_states` would reveal distribution skew and outliers without pulling raw rows past the Data API cap.
- **Historical vs live separation:** `public.model_evaluations` tags every row with `source = 'benchmark'` or `'live'` so live web usage does not mix unintentionally with controlled benchmark runs; **Analytics → Models** exposes `All / Live / Benchmark` filtering (currently `48` `beta_posterior_std` benchmark rows in Supabase; `EXP-20261227-*` pre-Beta pilot rows remain archived in `docs/reports/`).

## 6. Planned Ablations

1. **Beta uncertainty vs naive `1 - mastery`:** Measure how each model handles sparse high-mastery learners (`1/1` correct → `100%` mastery, `82%` uncertainty) under `beta_posterior_std`.
2. **Temporal recency:** Ingest timestamp-ordered `last_question_id` and windowed accuracy instead of lexicographic max ID.
3. **Single-agent vs multi-agent:** Compare deterministic `knowledge_agent` alone against the LangGraph orchestrated pipeline on stratified cases.
4. **Fine-tuned vs base open-weight model:** Train a parameter-efficient LoRA adapter on a held-out EDNet split and compare against base open-weight baselines using the same `--seed` test set.
