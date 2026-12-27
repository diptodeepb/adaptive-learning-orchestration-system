# ALOS Model Benchmark — `EXP-BETA-UNC-01-GROQ`

- **Generated (UTC):** 2026-12-27T09:27:58+00:00
- **Stratified sample size:** 12 learners across 4 rule tiers (seed `42`)
- **Confidence threshold:** 70%
- **Mode:** Isolated (no cross-model fallback)

| Model | Runs | Rule Acc | Primary Success | Validation Pass | Avg Conf | Agreement | Fallback | Heuristic | Retries | p50 | p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `groq/qwen/qwen3.8-27b` | 12 | 100.0% | 100.0% | 100.0% | 93.8% | 41.7% | 0.0% | 0 | 0 | 712.0 ms | 1045.1 ms |
| `groq/openai/gpt-oss-20b` | 12 | 100.0% | 100.0% | 100.0% | 90.0% | 66.7% | 0.0% | 0 | 5 | 878.5 ms | 1246.5 ms |
| `groq/openai/gpt-oss-120b` | 12 | 100.0% | 100.0% | 100.0% | 91.8% | 41.7% | 0.0% | 0 | 0 | 838.2 ms | 1677.6 ms |
