# LLM Gateway & Models

## 1. Configured Model Roster (`ai/llm_gateway.py`, `apps/api/main.py`, `apps/web/src/lib/settings.ts`)

| UI Label | Tag | LiteLLM Model ID | Underlying Provider ID | Notes |
| --- | --- | --- | --- | --- |
| `Qwen 3.8 27B (Groq)` | `Default` | `groq/qwen/qwen3.8-27b` | `qwen/qwen3.8-27b` | Alibaba Qwen 27B on Groq LPU (`100.0%` rule acc, `712.0 ms` p50 on `n=12`) |
| `GPT-OSS 20B (Groq)` | `Fast` | `groq/openai/gpt-oss-20b` | `openai/gpt-oss-20b` | OpenAI 20B open-weight on Groq LPU (`100.0%` rule acc, `878.5 ms` p50 on `n=12`) |
| `GPT-OSS 120B (Groq)` | `Capable` | `groq/openai/gpt-oss-120b` | `openai/gpt-oss-120b` | OpenAI 120B open-weight on Groq LPU (`100.0%` rule acc, `838.2 ms` p50 on `n=12`) |
| `Ministral 14B (Mistral)` | `Balanced` | `mistral/ministral-14b-latest` | `ministral-14b-latest` | Active Mistral 14B (`91.7%` rule acc, `1429.1 ms` p50 on `n=12`, `2 RPM` free limit) |

> **Routing & runtime note:** The leading `groq/` prefix is required by LiteLLM so `openai/gpt-oss-*` and `qwen/*` route to Groq's endpoint. Environment variables (`GROQ_API_KEY`, `MISTRAL_API_KEY`) do not hardcode model IDs. Set `LITELLM_LOCAL_MODEL_COST_MAP=True` (Config) to use LiteLLM's bundled pricing map and avoid remote GitHub fetch warnings on cold start. While `openrouter/` remains mapped in `PROVIDER_KEY_ENV`, `/api/v1/health` reports only the two active required providers (`groq`, `mistral`).

## 2. Deprecated / Retired Models (Replaced)

| Removed Model ID | Replacement | Reason Observed |
| --- | --- | --- |
| `groq/llama-3.3-70b-versatile` | `groq/openai/gpt-oss-120b` | Shut down by Groq (`NotFoundError: model does not exist or no access`) |
| `groq/llama-3.1-8b-instant` | `groq/openai/gpt-oss-20b` | Shut down by Groq (`NotFoundError: model does not exist or no access`) |
| `mistral/open-mistral-nemo` | `mistral/ministral-14b-latest` | Not listed in workspace `/v1/models`; `75.0%` pilot rule acc at `2 RPM` (see [evaluation.md](evaluation.md)) |

Any stale model ID left in a browser's `localStorage` automatically resets to `groq/qwen/qwen3.8-27b` via `sanitizeSettings()`.

## 3. Fallback Chain & Benchmark Isolation

`_build_model_chain(primary_model, disable_fallback=False)` places the user-selected model first, appends the remaining models from `FALLBACK_MODELS`, deduplicates, and filters to providers whose API key env var is configured (non-empty and not a `your_*` placeholder).

- **Production web requests:** When both `GROQ_API_KEY` and `MISTRAL_API_KEY` are set, all **4 models** are tried in order if upstream errors occur. If every LLM candidate fails, a deterministic safe fallback returns (`models_used[step] = "heuristic-fallback"`):
  - **Pedagogical step:** `ASSESS` if `uncertainty > 0.7`, else `PRACTICE` (`confidence = 0.50`).
  - **Conflict resolution step:** `ASSESS`.
- **Offline benchmark runs (`scripts/eval/benchmark_models.py`):** Run with `disable_fallback=True`, provider-aware call spacing (`min_call_interval_ms`), and HTTP `429` backoff retries so each model is evaluated strictly on its own responses without cross-model fallback spillover.

## 4. Prompt Construction & Rubric Alignment

Both gateway calls (`generate_pedagogical_proposal`, `orchestrate_conflict`) use:
- Low temperature (`0.1`) for reproducible JSON / action selection.
- Separated `system` instructions and `user` data messages with explicit XML-style data delimiters (`<learner_state>...</learner_state>` and `<payload>...</payload>`).
- Consistent mastery boundary alignment with `ai/agents/knowledge.py` (`mastery >= 0.8` → `ADVANCE` or `CHALLENGE`, `mastery < 0.4` → `LEARN` or `REMEDIATE`, `uncertainty > 0.7` → `ASSESS`, otherwise `PRACTICE` or `REVISE`).
- Strict post-hoc validation via `InterventionProposal.model_validate_json(...)` and `VALID_ACTIONS`.

## 5. Observed Free-Tier Provider Limits (Dec 2026)

Direct HTTP probes against Mistral Studio (`https://api.mistral.ai/v1/chat/completions`) and Groq (`https://api.groq.com/openai/v1/models`) recorded the following availability on the project's free-tier keys:

| Provider / Model ID | HTTP | Server Limit / Status |
| --- | :---: | --- |
| `mistral/ministral-14b-latest` | `200` | `2 RPM`, `40,000 TPM` |
| `mistral/ministral-8b-latest` | `200` | `2 RPM`, `40,000 TPM` |
| `mistral/ministral-3b-latest` | `200` | `2 RPM`, `40,000 TPM` |
| `mistral/codestral-latest` | `200` | `2 RPM`, `40,000 TPM` |
| `mistral/open-mistral-nemo` *(legacy)* | `200` | `2 RPM`, `40,000 TPM` (absent from `/v1/models`) |
| `mistral/magistral-small-latest` | `429` | `x-ratelimit-limit-req-minute: 0` (`code: 1300`) |
| `mistral/mistral-small-2603` | `429` | `x-ratelimit-limit-req-minute: 0` (`code: 1300`) |
| `mistral/mistral-medium-latest` | `429` | `x-ratelimit-limit-req-minute: 0` (`code: 1300`) |
| `mistral/mistral-5-nano` | `403` | `tier_not_allowed` (`code: 1910`) |
| `mistral/mistral-5-flash` | `403` | `tier_not_allowed` (`code: 1910`) |

On Groq's free tier, all three active chat models (`qwen/qwen3.8-27b`, `openai/gpt-oss-20b`, `openai/gpt-oss-120b`) are available on the workspace key (organization limits observed/documented at `10 RPM` / `100 RPD` / `8,000 TPM` as of mid-December 2026).

## 6. Cloud Fine-Tuning & Hosting Notes

For future parameter-efficient fine-tuning (LoRA / QLoRA) without local GPU hosting:
- Training can run on cloud GPUs (for example, Kaggle Notebooks, Google Colab, Lightning AI, or RunPod) using a held-out stratified EDNet split.
- Serving options that expose an HTTPS endpoint without bundling weights into Vercel include dedicated OpenAI-compatible inference hosts (vLLM / Modal / HF Inference Endpoints), Mistral's fine-tuning API, or Cloudflare Workers AI (`@cf/mistral/mistral-7b-instruct-v0.2-lora`, 10,000 free Neurons/day for custom LoRA adapter serving).

## 7. Open Model Questions

- Expand evaluation beyond `n = 12` per model (for example, `n = 40–60` held-out learners) and run threshold ablations (`EXP-THRESH-90`) while respecting Groq (`10 RPM` / `100 RPD`) and Mistral (`2 RPM`) free-tier quotas.
- Consider increasing `benchmark_models.py` default pacing for `groq/openai/gpt-oss-20b` from `2500ms` to `6500ms` to avoid the `5` rate-limit retries observed on `EXP-BETA-UNC-01-GROQ`.
- Evaluate whether Groq's `reasoning_effort` parameter (`low` / `medium` / `high`) affects pedagogical proposal quality or latency on `gpt-oss-*`.
