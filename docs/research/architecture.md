# System Architecture

## 1. High-Level Pipeline

ALOS separates **deterministic statistical estimation** from **LLM-based pedagogical reasoning**, coordinated by a LangGraph state machine (`ai/orchestrator.py`) behind a FastAPI backend (`apps/api/main.py`, deployed via `api/index.py` on Vercel).

```mermaid
flowchart TD
    UI["React SPA (apps/web)"] -->|"GET /api/v1/learner/constraints"| API["FastAPI (apps/api/main.py)"]
    UI -->|"GET /api/v1/learner/{id}/state"| API
    UI -->|"POST /api/v1/decisions + settings headers"| API
    API -->|"Validate ID + fetch authoritative row"| DB["Supabase Postgres (RLS: service_role only)"]
    API -->|"Invoke OrchestrationState"| START["START"]
    START --> KA["knowledge_agent (deterministic)"]
    KA --> PA["pedagogical_agent (LLM Gateway)"]
    PA --> VAL["deterministic_validator (confidence threshold)"]
    VAL -->|"Eligible agree or <=1"| END["END"]
    VAL -->|"Eligible disagree"| MED["orchestrate_conflict (LLM Gateway)"]
    MED --> END
    END --> LOG["insert_session_logs (SHA-256 token hash)"]
    LOG --> DB
```

## 2. Core Schemas (`packages/schemas/state.py`)

| Schema | Field | Type / Bounds | Notes |
| --- | --- | --- | --- |
| `LearnerState` | `mastery` | `float`, `[0.0, 1.0]` | Aggregated accuracy score from `public.learner_states` |
| | `uncertainty` | `float`, `[0.0, 1.0]` | Currently `round(1.0 - mastery, 2)` |
| | `concept_id` | `str`, `1-64`, `^[a-zA-Z0-9_-]+$` | Last question ID from dataset |
| `InterventionProposal` | `agent` | `str`, `1-64` | e.g., `knowledge`, `pedagogical` |
| | `action` | `Literal[...]` | `LEARN`, `PRACTICE`, `ASSESS`, `REVISE`, `REMEDIATE`, `CHALLENGE`, `ADVANCE`, `SWITCH_MODALITY`, `PAUSE` |
| | `confidence` | `float`, `[0.0, 1.0]` | Used by threshold validator |
| | `reasoning` | `str`, `1-1000` | Human-readable rationale |
| `OrchestrationState` | `filtered_agents` | `list[str]` | Proposals dropped below `confidence_threshold` |
| | `models_used` | `dict[str, str]` | Winning model per step (`pedagogical`, `orchestrator`) |
| | `models_attempted` | `dict[str, list[str]]` | Ordered attempt chain per step |

## 3. Agent & Validator Logic

### `knowledge_agent` (`ai/agents/knowledge.py`)
Purely deterministic threshold policy over `mastery`:

| Condition | Action | Confidence |
| --- | --- | --- |
| `mastery < 0.4` | `LEARN` | `0.80` |
| `0.4 <= mastery < 0.8` | `PRACTICE` | `0.70` |
| `mastery >= 0.8` | `CHALLENGE` | `0.90` |

### `pedagogical_agent` (`ai/agents/pedagogical.py`)
Delegates to `generate_pedagogical_proposal()` in `ai/llm_gateway.py` with structured JSON output (`response_format={"type": "json_object"}`), validated through `InterventionProposal.model_validate_json(...)`.

### `deterministic_validator` (`ai/orchestrator.py`)
Applies the user-configured `confidence_threshold` (default `0.70`, range `[0.00, 1.00]`):

- **No proposals returned** → `NONE` (`FAILED_NO_PROPOSALS`).
- **0 qualifying proposals** (`confidence < threshold` for all) → safe fallback `ASSESS` (`BELOW_CONFIDENCE_THRESHOLD`).
- **1+ qualifying proposals that agree** → highest-confidence qualifying action (`PASSED`, or `PASSED_FILTERED` if another proposal was dropped).
- **2+ qualifying proposals that disagree** → calls `orchestrate_conflict()` with **only the qualifying proposals** (`RESOLVED_BY_ORCHESTRATOR`, or `RESOLVED_FILTERED` if another proposal was dropped).

## 4. Security & Data Isolation

- **Database access:** RLS enabled on `public.learner_states` and `public.session_logs`; all privileges revoked from `public`, `anon`, and `authenticated` and granted solely to `service_role`.
- **Authoritative verification:** `POST /api/v1/decisions` requires `X-Subject-Id`, validates format/length (`^[a-z0-9]{2,<db_max>}$`), and re-fetches `LearnerState` from Supabase; client-supplied `mastery`, `uncertainty`, and `concept_id` are ignored.
- **Session isolation:** Each browser tab generates a 128-bit secret token stored in `sessionStorage`, paired with a display ID (`ALO-SES-XXXXXX`). Postgres stores only its SHA-256 hash (`session_token_hash`), and `GET /api/v1/logs` strictly scopes reads to that hash with `?limit=1..1000` (default `100`).
- **Header & model allowlisting:** `X-LLM-Model`, `X-Confidence-Threshold`, `X-Verbose-Logging`, and `X-Max-Log-Entries` are strictly parsed and bounded server-side.
- **HTTP headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`.
- **Locked fallback ID:** `defaultStudentId` (`u63386`) is read-only in Settings and forced to the constant in `apps/web/src/lib/settings.ts` regardless of `localStorage` contents.
- **Provider key status exposure:** `GET /api/v1/health` returns boolean flags in `ai_providers` (`mistral`, `groq`, `openrouter`) indicating non-empty, non-placeholder env vars without exposing secret values, prefixes, or lengths.

## 5. Runtime Settings Enforcement

All editable settings in `/settings` are real and enforced on the backend:

| Setting | Header / Query | Default | Effect |
| --- | --- | --- | --- |
| `model` | `X-LLM-Model` | `mistral/open-mistral-nemo` | First model attempted in the 3-model chain |
| `confidenceThreshold` | `X-Confidence-Threshold` | `0.70` | Filters proposals inside `deterministic_validator` |
| `tracingEnabled` | `X-Verbose-Logging` | `true` | `false` omits `ROUTER`, `AGENT (...)`, and `DIAGNOSTICS` logs |
| `maxContextLogs` | `X-Max-Log-Entries` / `?limit=` | `100` | Caps returned rows in `GET /api/v1/logs` (`1-1000`) |
| `defaultStudentId` | *(client fallback only)* | `u63386` | Locked; used only if `/api/v1/learner/random` fails on initial load |
