# ALOS Model Benchmark — `EXP-BETA-UNC-01-MISTRAL`

- **Generated (UTC):** 2026-12-27T09:50:32+00:00
- **Stratified sample size:** 12 learners across 4 rule tiers (seed `42`)
- **Confidence threshold:** 70%
- **Mode:** Isolated (no cross-model fallback)

| Model | Runs | Rule Acc | Primary Success | Validation Pass | Avg Conf | Agreement | Fallback | Heuristic | Retries | p50 | p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `mistral/ministral-14b-latest` | 12 | 91.7% | 100.0% | 100.0% | 95.0% | 50.0% | 0.0% | 0 | 0 | 1429.1 ms | 2060.1 ms |
