# Evaluation Protocol & Metrics

No formal benchmark suite has been executed yet. This document defines **what to measure** so evaluation runs remain reproducible and directly comparable across models, thresholds, and future algorithmic changes.

## 1. Proposed Metrics

| Category | Metric | Source / Signal |
| --- | --- | --- |
| **Agreement & Conflict** | Inter-agent disagreement rate | Fraction of runs where `knowledge_agent` and `pedagogical_agent` differ |
| | Threshold filter rate | Counts of `BELOW_CONFIDENCE_THRESHOLD`, `PASSED_FILTERED`, `RESOLVED_FILTERED` |
| | Safe fallback rate | Fraction of decisions ending in `ASSESS` due to threshold or gateway failure |
| **LLM Reliability** | Primary model success rate | `models_used[step] == settings_applied.model` |
| | Failover frequency | `len(models_attempted[step]) > 1` |
| | Heuristic fallback rate | `models_used[step] == "heuristic-fallback"` |
| | Structured JSON validity | Rate of responses passing `InterventionProposal.model_validate_json` on first try |
| **Efficiency** | End-to-end latency (p50 / p95) | Wall time for `POST /api/v1/decisions` |
| | Per-provider latency | Timed inside `ai/llm_gateway.py` (planned) |
| **Pedagogical Alignment** | Rule consistency | Share of LLM proposals satisfying the stated mastery/uncertainty rubric |
| | Sensitivity to `confidence_threshold` | Sweep `0.50`, `0.60`, `0.70`, `0.80`, `0.90`, `0.95` over fixed student sample |

## 2. Experiment Matrix (Template — Pending Runs)

Use a fixed stratified sample of real EDNet `subject_id`s spanning Beginner (`< 0.50`), Intermediate (`0.50–0.80`), and Advanced (`>= 0.80`).

| Run ID | Primary Model | Threshold | Sample Size | Disagreement % | Filtered % | Primary Success % | Heuristic Fallback % | p50 Latency | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `EXP-01` | `mistral/open-mistral-nemo` | `0.70` | *TBD* | *TBD* | *TBD* | *TBD* | *TBD* | *TBD* | Baseline |
| `EXP-02` | `groq/openai/gpt-oss-120b` | `0.70` | *TBD* | *TBD* | *TBD* | *TBD* | *TBD* | *TBD* | Capable tier comparison |
| `EXP-03` | `groq/openai/gpt-oss-20b` | `0.70` | *TBD* | *TBD* | *TBD* | *TBD* | *TBD* | *TBD* | Fast tier comparison |
| `EXP-04` | `mistral/open-mistral-nemo` | `0.90` | *TBD* | *TBD* | *TBD* | *TBD* | *TBD* | *TBD* | Strict threshold ablation |

## 3. Recommended Analytics Addition

The current **Analytics** radar chart plots compositional percentages (`Advanced %`, `Intermediate %`, `Beginner %`, which sum to 100%) alongside unrelated scalars (`Global Accuracy`, `Engagement`). Adding a **10-bin Mastery Distribution Histogram** (`0–10%` … `90–100%`) computed via a Postgres RPC (`get_mastery_histogram()`) over `public.learner_states` would reveal skew, bimodality, and outliers across the dataset without pulling raw rows past the 1,000-row Data API cap.

## 4. Planned Ablations

1. **Uncertainty formulation:** Replace `1 - mastery` with sample-size-aware uncertainty (using `total_questions` already stored in `learner_states`) and compare `ASSESS` trigger rates on sparse vs high-activity learners.
2. **Temporal recency:** Ingest timestamp-ordered `last_question_id` and windowed accuracy instead of lexicographic max ID.
3. **Single-agent vs multi-agent:** Compare deterministic `knowledge_agent` alone against the LangGraph orchestrated pipeline across stratified cases.
