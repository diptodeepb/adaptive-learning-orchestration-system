# LLM Gateway & Models

## 1. Configured Model Roster (`ai/llm_gateway.py`, `apps/api/main.py`, `apps/web/src/lib/settings.ts`)

| UI Label | Tag | LiteLLM Model ID | Underlying Provider ID | Notes |
| --- | --- | --- | --- | --- |
| `Mistral · Open-Nemo` | `Default` | `mistral/open-mistral-nemo` | `open-mistral-nemo` | Balanced reasoning & JSON adherence |
| `Groq · GPT-OSS 120B` | `Capable` | `groq/openai/gpt-oss-120b` | `openai/gpt-oss-120b` | High-capacity open-weight model via Groq LPU |
| `Groq · GPT-OSS 20B` | `Fast` | `groq/openai/gpt-oss-20b` | `openai/gpt-oss-20b` | Low-latency open-weight model via Groq LPU |

> **Routing prefix note:** The leading `groq/` prefix is required by LiteLLM so `openai/gpt-oss-*` routes to Groq's endpoint instead of OpenAI's. Environment variables (`GROQ_API_KEY`, `MISTRAL_API_KEY`) do not hardcode model IDs. While `openrouter/` remains mapped in `PROVIDER_KEY_ENV` and `/api/v1/health`, no OpenRouter model is currently included in `ALLOWED_LLM_MODELS`, `FALLBACK_MODELS`, or `MODEL_OPTIONS`.

## 2. Deprecated Models (Replaced)

Groq announced deprecation of the previously configured Llama models on **June 17, 2026** and shut them down for free/developer tiers on **August 16, 2026**:

| Removed Model ID | Replacement | Error Observed |
| --- | --- | --- |
| `groq/llama-3.3-70b-versatile` | `groq/openai/gpt-oss-120b` | `NotFoundError: GroqException - model does not exist or no access` |
| `groq/llama-3.1-8b-instant` | `groq/openai/gpt-oss-20b` | `NotFoundError: GroqException - model does not exist or no access` |

Any stale deprecated model ID left in a browser's `localStorage` automatically resets to `mistral/open-mistral-nemo` via `sanitizeSettings()`.

## 3. Fallback Chain & Transparency

`_build_model_chain(primary_model)` always places the user-selected model first, appends the remaining models from `FALLBACK_MODELS`, deduplicates, and filters to providers whose API key env var is configured (non-empty and not a `your_*` placeholder).

- When both `MISTRAL_API_KEY` and `GROQ_API_KEY` are set, **all 3 models** are tried regardless of which one is selected first.
- If every LLM candidate fails, the gateway returns a deterministic safe fallback (`models_used[step] = "heuristic-fallback"`):
  - **Pedagogical step:** `ASSESS` if `uncertainty > 0.7`, else `PRACTICE` (`confidence = 0.50`).
  - **Conflict resolution step:** `ASSESS`.
- Both `models_used` (winner per step) and `models_attempted` (full ordered chain per step) are returned by `/api/v1/decisions`, logged in `ORCHESTRATOR` events, and displayed in Dashboard **Execution Details**.
- `GET /api/v1/health` reports per-provider boolean flags (`ai_providers`), allowing `/settings` to show the missing API key warning only when a required selectable provider (`MISTRAL_API_KEY` or `GROQ_API_KEY`) is absent from the backend environment.

## 4. Prompt Construction & Injection Defense

Both gateway calls (`generate_pedagogical_proposal`, `orchestrate_conflict`) use:
- Low temperature (`0.1`) for reproducible JSON / action selection.
- Separated `system` instructions and `user` data messages.
- Explicit XML-style data delimiters (`<learner_state>...</learner_state>` and `<payload>...</payload>`) instructing the model to treat enclosed JSON strictly as passive data.
- Strict post-hoc validation:
  - Pedagogical response parsed with `InterventionProposal.model_validate_json(...)` (enforces `Literal` actions, `[0, 1]` confidence bounds, and string lengths).
  - Conflict resolution output trimmed/uppercased and checked against `VALID_ACTIONS` (defaults to `ASSESS` on invalid output).

## 5. Open Model Questions

- Live latency, JSON-validity rate, and action-agreement comparisons between `open-mistral-nemo`, `gpt-oss-120b`, and `gpt-oss-20b` have **not yet been formally benchmarked**.
- Evaluate whether Groq's `reasoning_effort` parameter (`low` / `medium` / `high`) affects pedagogical proposal quality or latency on `gpt-oss-*`.
