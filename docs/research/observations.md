# Research & Engineering Observations

Key milestones, architectural trade-offs, and runtime observations drawn directly from repository history and live system testing. Entries are ordered by system evolution (no dates).

---

## 1. Architectural Evolution (from Git History)

### Foundation & Initial Prototype (`c21706c`)
- Started as a FastAPI backend paired with a React + Vite SPA (`AgentProposals`, `InterventionCard`, `LearnerStateWidget`), unified local launcher (`start.py`), and initial Supabase config scaffolding.

### Multi-Agent Core & Feature Modularization (`da8e071`)
- Introduced the LangGraph orchestration pipeline (`ai/orchestrator.py`), separating a deterministic `knowledge_agent` from an LLM-powered `pedagogical_agent` via a shared `litellm` gateway (`ai/llm_gateway.py`) and Pydantic/TypedDict contracts (`packages/schemas/state.py`).
- Reorganized the frontend into feature modules (`dashboard`, `analytics`, `settings`) with a persistent theme toggle and initial offline EDNet scripts (`aggregate_to_hf.py`, `calculate_mastery.py`, `ingest_to_duckdb.py`).

### Session Logging Recovery (`3009177`)
- Restored and expanded persistent orchestration logging with a dedicated `SessionLogs` view and refined backend data handling.

### Runtime Compatibility Across Python Versions (`f8cc9d0`, PR #1)
- Adjusted schema typing, FastAPI setup, and launcher process management to support newer Python releases up to Python `3.15.3`.

### Migration from DuckDB to Supabase & Serverless Readiness (`9922b37`, PR #2)
- Replaced local DuckDB/Hugging Face runtime caching with Supabase Postgres (`public.learner_states`, `public.session_logs`), removing heavy runtime data dependencies (`scripts/dataset/ingest_to_supabase.py` streams EDNet into Postgres offline).
- Locked tables down with Row Level Security and `service_role`-only grants, and introduced Postgres RPCs (`get_random_learner_id()`, `get_analytics_summary()`) to bypass the 1,000-row Data API cap.
- Added Vite `/api` proxying, `api/index.py`, and `vercel.json` pinned to `bom1` (Mumbai) to align serverless execution with Supabase (`ap-south-1`).

### Build & Packaging Fixes (`b0f7f62`, `abdeb3c`, PR #3)
- **`.gitignore` mismatch:** An ignore rule inadvertently excluded `apps/web/src/lib/api.ts` from version control, breaking clean checkouts/deploys until explicitly restored and tracked.
- **Explicit root dependencies:** Added runtime packages directly to the root `requirements.txt` so Vercel Python Functions resolve all imports cleanly without manual transitive assumptions.

### Research UI & Mobile Responsiveness (`e0e7a09`, PR #4)
- Established a cohesive tactile 3D design system (`IBM Plex Sans`/`Mono`), responsive sidebar/drawer layout, stacked mobile card view for session logs, and a theme-aware radar chart in Analytics.

### Academic Provenance & Legal Protection (`0c0ee86`, PR #5)
- Added a custom non-open-source `LICENSE` clarifying public-audit intent, repository and UI footer disclaimers, GitHub link, and initial brand mark (`logo.svg`).

---

## 2. Validation, Security & Settings Observations (`fc89550`, PR #6)

### Authoritative Verification Preserves Log Integrity
- Previously, querying an unknown Student ID (e.g., `hellob`) fell back to a default `LearnerState` (`mastery: 0.10`, `uncertainty: 0.90`, `concept_id: "unknown"`) and ran the full pipeline, writing logs indistinguishable from real evaluations.
- **Update:** Missing rows now return `404` and database outages return `503`. `POST /api/v1/decisions` requires a validated `X-Subject-Id` header and re-fetches the authoritative state from Postgres before invoking the pipeline or inserting logs.

### EDNet ID Length Variability
- Live random sampling returned 7-character EDNet IDs (`u329703`, `u638397`: `u` + 6 digits), whereas the offline fallback `u63386` is 6 characters (`u` + 5 digits).
- Rather than hard-capping at 6 characters (which would exclude valid sampled records), input validation enforces lowercase alphanumeric characters bounded dynamically by `get_subject_id_max_length()` (`max(char_length(subject_id))`, with a safe `2-12` fallback).

### PostgREST Schema Cache Behavior (`PGRST202`)
- Deploying code that calls a new Postgres RPC before running its migration triggers `PGRST202` (*function not found in schema cache*).
- **Mitigation:** Short negative caching (`60s`) on the fallback value prevents repeated failing RPC round-trips while recovering automatically once migrated. If `PGRST202` persists immediately after creating a function, `NOTIFY pgrst, 'reload schema';` refreshes PostgREST's cache.

### End-to-End Settings Verification
- An audit showed that while `model` reached the backend, `tracingEnabled`, `confidenceThreshold`, and `maxContextLogs` were previously persisted client-side only, and model failovers appeared only in server stdout.
- All editable controls are now enforced server-side via validated headers/query parameters (`X-LLM-Model`, `X-Confidence-Threshold`, `X-Verbose-Logging`, `X-Max-Log-Entries`, `GET /api/v1/logs?limit=`), with default `maxContextLogs` set to `100` and `defaultStudentId` (`u63386`) locked against client tampering.
- A controlled-input edge case in `Max Log Entries` (where clearing the field immediately clamped `NaN` to `1`) was resolved by holding raw digit text until blur/save.

---

## 3. Model Gateway & Live Execution Observations

### Upstream Model Deprecation & Failover Verification
- Live runs with `groq/llama-3.3-70b-versatile` and `groq/llama-3.1-8b-instant` returned `litellm.NotFoundError` following Groq's upstream retirement of those endpoints, automatically triggering failover to `mistral/open-mistral-nemo`.
- Replaced them with Groq's current open-weight replacements `groq/openai/gpt-oss-120b` (`Capable`) and `groq/openai/gpt-oss-20b` (`Fast`). Retaining the `groq/` prefix is required so LiteLLM routes to Groq rather than OpenAI; no `.env` changes are needed.
- Added `models_used` and `models_attempted` tracking across all three candidates (plus `heuristic-fallback` if all providers fail) so both Session Logs and Dashboard Execution Details reflect per-step failovers transparently.

### Observed Orchestration Traces
| Subject ID | Mastery | Uncertainty | Concept | Threshold | Knowledge | Pedagogical | Final Action | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `u329703` | `0.73` | `0.27` | `q6528` | `0.70` | `PRACTICE` (`0.70`) | `PRACTICE` (`0.95`) | `PRACTICE` | `PASSED` |
| `u63386` | *verified DB* | *verified DB* | *verified DB* | `0.95` | *filtered `< 0.95`* | *filtered `< 0.95`* | `ASSESS` | `BELOW_CONFIDENCE_THRESHOLD` |

### Threshold Interaction with Deterministic Agent Confidence
- `knowledge_agent` outputs fixed confidences by mastery tier: `0.70` (`PRACTICE`, `0.40-0.80`), `0.80` (`LEARN`, `< 0.40`), and `0.90` (`CHALLENGE`, `>= 0.80`).
- Consequently, any `confidence_threshold > 0.70` filters out `knowledge_agent` for mid-mastery learners, and `> 0.90` filters it out for all learners - important context when running threshold ablation studies in [evaluation.md](evaluation.md).

### UI Craft & Consistency Notes
- Refined light mode (default, warm cream paper + coffee brown core) and dark mode (neutral grey-black surfaces `#0A0A0B` / `#0F0F11` / `#161618` with warm cream contrasts `#EADEC8` / `#F0EADE` / `#E0D6C4` matched to `logo.svg`), syntax-highlighted JSON rendering, consistent model trait tags (`Default`, `Capable`, `Fast`) in `ModelSelect`, labeled `Randomize` button, a responsive 4-tile **Execution Details** grid, theme-aware sidebar SVG logos (`logo-light.svg` in light mode, `logo.svg` in dark mode) with `favicon.svg` strictly reserved for the browser favicon, and a conditional backend API key warning in Settings that only appears (with exact missing env var name) when `MISTRAL_API_KEY` or `GROQ_API_KEY` is unconfigured in `/api/v1/health`.
