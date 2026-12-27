# System Architecture

## 1. High-Level Pipeline

ALOS separates **deterministic statistical estimation** from **LLM-based pedagogical reasoning**, coordinated by a LangGraph state machine (`ai/orchestrator.py`) behind a FastAPI backend (`apps/api/main.py`, deployed via `api/index.py` on Vercel).

```mermaid
flowchart TD
    UI["React SPA (apps/web)"] -->|"GET /api/v1/learner/constraints"| API["FastAPI (apps/api/main.py)"]
    UI -->|"GET /api/v1/learner/{id}/state"| API
    UI -->|"POST /api/v1/decisions + settings headers"| API
    UI -->|"GET /api/v1/analytics/models?source=..."| API
    UI -->|"GET /api/v1/analytics/dataset"| API
    API -->|"Validate ID + fetch authoritative row"| DB["Supabase Postgres (RLS: service_role only)"]
    API -->|"Invoke OrchestrationState"| START["START"]
    START --> KA["knowledge_agent (deterministic)"]
    KA --> PA["pedagogical_agent (LLM Gateway)"]
    PA --> VAL["deterministic_validator (threshold + equivalence)"]
    VAL -->|"Eligible agree / equivalent or <=1"| END["END"]
    VAL -->|"Eligible genuinely disagree"| MED["orchestrate_conflict (LLM Gateway)"]
    MED --> END
    END --> LOG["insert_session_logs (SHA-256 token hash)"]
    END --> EVAL["insert_model_evaluation (privacy-safe historical row)"]
    LOG --> DB
    EVAL --> DB
```

## 2. Core API Endpoints (`apps/api/main.py`)

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/v1/health` | `GET` | Minimal liveness & dependency status (`status`, `ai_providers_connected`, `groq`/`mistral` flags, `supabase_configured`) without exposing internal models or route maps |
| `/api/v1/learner/constraints` | `GET` | Dynamic Student ID min/max length bounds from Postgres |
| `/api/v1/learner/random` | `GET` | Uniform random `subject_id` via SQL RPC |
| `/api/v1/learner/{subject_id}/state` | `GET` | Verified `LearnerState` with sample-size-aware Beta(1, 1) uncertainty |
| `/api/v1/decisions` | `POST` | Runs the LangGraph pipeline, logs session events, and persists a privacy-safe row in `public.model_evaluations` (`source='live'`) |
| `/api/v1/logs` | `GET` | Returns session-scoped logs (`X-Session-Token` required, `?limit=1..1000`) |
| `/api/v1/analytics/models` | `GET` | Historical per-model metrics (`?source=all\|benchmark\|live`) in backend decimal format (`0.0–1.0`) |
| `/api/v1/analytics/dataset` | `GET` | Global EDNet cohort summary and radar distribution from Postgres |
| `/api/v1/analytics` | `GET` | Backward-compatible combined payload returning both dataset and model analytics |

## 3. Core Schemas (`packages/schemas/state.py`)

| Schema | Field | Type / Bounds | Notes |
| --- | --- | --- | --- |
| `LearnerState` | `mastery` | `float`, `[0.0, 1.0]` | Aggregated accuracy score from `public.learner_states` |
| | `uncertainty` | `float`, `[0.0, 1.0]` | Normalized Beta(1, 1) posterior std from `(correct_answers, total_questions)` via `ai/metrics.py` |
| | `concept_id` | `str`, `1-64`, `^[a-zA-Z0-9_-]+$` | Last question ID from dataset |
| `InterventionProposal` | `agent` | `str`, `1-64` | e.g., `knowledge`, `pedagogical` |
| | `action` | `Literal[...]` | `LEARN`, `PRACTICE`, `ASSESS`, `REVISE`, `REMEDIATE`, `CHALLENGE`, `ADVANCE`, `SWITCH_MODALITY`, `PAUSE` |
| | `confidence` | `float`, `[0.0, 1.0]` | Stored as decimal in backend; displayed as percentage on frontend |
| | `reasoning` | `str`, `1-1000` | Human-readable rationale |
| `OrchestrationState` | `filtered_agents` | `list[str]` | Proposals dropped below `confidence_threshold` |
| | `models_used` | `dict[str, str]` | Winning model per step (`pedagogical`, `orchestrator`) |
| | `models_attempted` | `dict[str, list[str]]` | Ordered attempt chain per step |

## 4. Agent & Validator Logic

### `knowledge_agent` (`ai/agents/knowledge.py`)
Deterministic threshold policy over `mastery`:

| Condition | Action | Confidence |
| --- | --- | --- |
| `mastery < 0.4` | `LEARN` | `0.80` |
| `0.4 <= mastery < 0.8` | `PRACTICE` | `0.70` |
| `mastery >= 0.8` | `CHALLENGE` | `0.90` |

### `pedagogical_agent` (`ai/agents/pedagogical.py`)
Delegates to `generate_pedagogical_proposal()` in `ai/llm_gateway.py` with structured JSON output (`response_format={"type": "json_object"}`), validated through `InterventionProposal.model_validate_json(...)`.

### `deterministic_validator` (`ai/orchestrator.py`)
Applies `confidence_threshold` (default `0.70`, range `[0.00, 1.00]`) and **canonical action equivalence** (`LEARN ≈ REMEDIATE`, `PRACTICE ≈ REVISE`, `CHALLENGE ≈ ADVANCE`):

- **No proposals returned** → `NONE` (`FAILED_NO_PROPOSALS`).
- **0 qualifying proposals** (`confidence < threshold` for all) → safe fallback `ASSESS` (`BELOW_CONFIDENCE_THRESHOLD`).
- **1+ qualifying proposals that agree or are semantically equivalent** → highest-confidence qualifying action (`PASSED`, or `PASSED_FILTERED` if another proposal was dropped) with no extra LLM call.
- **2+ qualifying proposals that genuinely disagree** → calls `orchestrate_conflict()` with only the qualifying proposals (`RESOLVED_BY_ORCHESTRATOR`, or `RESOLVED_FILTERED` if another proposal was dropped).

## 5. Frontend Structure (`apps/web`)

- **Percentage presentation:** All confidence, mastery, uncertainty, threshold, and model-accuracy decimals are formatted as percentages exclusively on the frontend (`apps/web/src/lib/format.ts`), while backend APIs and storage remain decimal `[0.0, 1.0]`.
- **Split Analytics routes:** `/analytics/models` (**Model Accuracy** — historical KPIs, responsive horizontal-mobile / vertical-desktop grouped bar chart, per-model breakdown table, `All / Live / Benchmark` filter) and `/analytics/dataset` (**Dataset Overview** — EDNet cohort cards and radar chart), with `/analytics` redirecting to `/analytics/models`.
- **Chart accessibility & theming:** Explicit dark-mode tooltip (`labelStyle`, `itemStyle`) and legend contrast, clean neutral UI labels, and suppressed mobile tap-highlight / SVG focus outlines on Recharts containers (`apps/web/src/index.css`) while preserving keyboard focus rings on form controls.

## 6. Security & Data Isolation

- **Database access:** RLS enabled on `public.learner_states`, `public.session_logs`, and `public.model_evaluations`; all privileges revoked from `public`, `anon`, and `authenticated` and granted solely to `service_role`.
- **Privacy-safe historical evaluations:** `public.model_evaluations` intentionally omits `subject_id`, `session_id`, and `session_token_hash`, allowing global cross-session aggregation without exposing user or learner identifiers.
- **Authoritative verification:** `POST /api/v1/decisions` requires `X-Subject-Id`, validates format/length (`^[a-z0-9]{2,<db_max>}$`), and re-fetches `LearnerState` from Supabase; client-supplied `mastery`, `uncertainty`, and `concept_id` are ignored.
- **Session isolation:** Each browser tab generates a 128-bit secret token stored in `sessionStorage`, paired with a display ID (`ALO-SES-XXXXXX`). Postgres stores only its SHA-256 hash (`session_token_hash`), and `GET /api/v1/logs` strictly scopes reads to that hash with `?limit=1..1000` (default `100`).
- **Header & model allowlisting:** `X-LLM-Model`, `X-Confidence-Threshold`, `X-Verbose-Logging`, and `X-Max-Log-Entries` are strictly parsed and bounded server-side.
- **CORS & request hardening (OWASP API 2023):** `ALLOWED_ORIGINS` defaults to empty (same-origin only), methods restricted to `GET`, `POST`, `OPTIONS`, explicit header allowlist, `16 KB` request body cap (`413`), `math.isfinite` guard rejecting `NaN`/`Inf` thresholds, malformed `X-Session-Token` returns `401`, `/docs` + `/redoc` + `/openapi.json` disabled when `VERCEL_ENV=production` unless `ENABLE_API_DOCS=true`, and per-IP sliding-window rate limiting (`429` + `Retry-After`: `15/min` on `POST /api/v1/decisions`, `60/min` on `GET /api/v1/logs`, `120/min` on learner/analytics reads; per warm instance).
- **LLM & transport safety:** `litellm.completion` enforces a `25s` timeout, validates non-empty string output before JSON/action parsing, and `SUPABASE_URL` requires `https://` outside localhost.
- **Minimal health endpoint:** `GET /api/v1/health` returns only liveness and required dependency flags (`status`, `ai_providers_connected`, `ai_providers: {groq, mistral}`, `supabase_configured`) without exposing internal model lists, route maps, or algorithm names.
- **HTTP & CSP headers (OWASP Web 2025):** API responses set `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, and `Cache-Control: no-store` on dynamic session/learner endpoints. `vercel.json` sets matching headers plus a strict Content-Security-Policy (`script-src 'self'`, `connect-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`), with theme initialization moved out of inline HTML into `apps/web/public/theme-init.js`.
- **Locked fallback ID:** `defaultStudentId` (`u63386`) is read-only in Settings and forced to the constant in `apps/web/src/lib/settings.ts` regardless of `localStorage` contents.

## 7. Runtime Settings Enforcement

| Setting | Header / Query | Default | Effect |
| --- | --- | --- | --- |
| `model` | `X-LLM-Model` | `groq/qwen/qwen3.8-27b` | First model attempted in the 4-model chain |
| `confidenceThreshold` | `X-Confidence-Threshold` | `0.70` | Filters proposals inside `deterministic_validator` |
| `tracingEnabled` | `X-Verbose-Logging` | `true` | `false` omits `ROUTER`, `AGENT (...)`, and `DIAGNOSTICS` logs |
| `maxContextLogs` | `X-Max-Log-Entries` / `?limit=` | `100` | Caps returned rows in `GET /api/v1/logs` (`1-1000`) |
| `defaultStudentId` | *(client fallback only)* | `u63386` | Locked; used only if `/api/v1/learner/random` fails on initial load |
