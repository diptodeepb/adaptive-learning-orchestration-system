<div align="center">
  <img src="apps/web/public/logo-light.svg" alt="ALOS Logo (Light)" width="88" height="88" />&nbsp;&nbsp;&nbsp;<img src="apps/web/public/logo.svg" alt="ALOS Logo (Dark)" width="88" height="88" />
  <h1>ALOS: Adaptive Learning Orchestration System</h1>
  <p>
    An intelligent, multi-agent platform designed to orchestrate pedagogical interventions based on learner mastery and system uncertainty, utilizing the EDNet dataset.
  </p>
  <p>
    This research project leverages a deterministic statistical agent alongside a dynamic LLM Gateway to negotiate learning strategies in real-time. It resolves pedagogical conflicts dynamically using a LangGraph state machine.
  </p>
</div>

---

## Table of Contents

- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
  - [Repository Layout](#repository-layout)
- [Prerequisites](#prerequisites)
- [Local Installation & Setup](#local-installation-setup)
- [Running Locally](#running-locally)
- [Deploying to Vercel (Single Monorepo)](#deploying-to-vercel)
- [Key Features](#key-features)
- [Academic Provenance, License & Legal Notice](#academic-provenance-license-legal-notice)

---

<a id="technology-stack"></a>
## 🚀 Technology Stack

- **Backend**: [FastAPI](https://fastapi.tiangolo.com/) & [LangGraph](https://python.langchain.com/v0.1/docs/langgraph/) (stateful multi-agent workflows), served via Vercel Python Functions in production (`api/index.py`).
- **Database**: [Supabase](https://supabase.com/) (Postgres) storing pre-aggregated learner states (`learner_states`), token-scoped orchestration logs (`session_logs`), and privacy-safe historical model evaluations (`model_evaluations`) with Row Level Security locked down to `service_role`.
- **LLM Gateway**: `litellm` supporting a 4-model, 3-lab open-weight roster — **Groq (`qwen/qwen3.8-27b` - Default, `openai/gpt-oss-20b` - Fast, `openai/gpt-oss-120b` - Capable)** and **Mistral (`ministral-14b-latest` - Balanced)** — with automatic fallback ordering on live requests, isolated benchmarking mode (`disable_fallback=True`) for evaluation, and deterministic safe heuristics if all providers fail. Every model attempted and used is reported transparently in logs and the UI.
- **Frontend**: React (SPA), Vite, and [Tailwind CSS v3](https://tailwindcss.com/) with a tactile 3D research UI: **light mode by default** (warm cream paper with coffee brown elements and deep ink-like editorial accents) and a **dark neutral grey-black mode** (`#0A0A0B` canvas, `#0F0F11` sidebar, `#161618` cards) with **warm cream contrasts** (`#EADEC8`, `#F0EADE`, `#E0D6C4`) matched to `logo.svg`, persisted via `localStorage` (`alo_theme`). Renders theme-aware sidebar SVG logos (`logo-light.svg` / `logo.svg`) while keeping `favicon.svg` strictly as the favicon. Features `IBM Plex Sans`/`Mono` typography, syntax-highlighted JSON state, a custom accessible React model picker (`ModelSelect`), responsive mobile views, and `/api` proxying for same-origin requests.
- **Data Pipeline**: Standalone Hugging Face → Supabase ingestion script (`scripts/dataset/ingest_to_supabase.py`) supporting both pre-aggregated repos and direct `mgor/EDNet` streaming.

<a id="system-architecture"></a>
## 🧠 System Architecture

The core orchestration loop runs on LangGraph and processes a `LearnerState` through a multi-agent pipeline:

1. **Knowledge Agent**: Deterministic agent recommending actions (e.g., `LEARN`, `PRACTICE`, `CHALLENGE`) based on statistical mastery thresholds.
2. **Pedagogical Agent**: LLM-powered reasoning engine evaluating learner telemetry to output a structured pedagogical JSON proposal.
3. **Orchestrator Gateway**: State machine node resolving disagreements between agents using LLM mediation and confidence heuristics.

<a id="repository-layout"></a>
### Repository Layout

- `api/index.py` - Vercel serverless entrypoint exposing the FastAPI app from the repo root.
- `apps/api/` - FastAPI routes (`main.py`), Supabase client (`supabase_client.py`), data service (`data_service.py`), and lean runtime `requirements.txt`.
- `apps/web/` - React + Vite dashboard with relative `/api/v1/...` requests (`src/lib/api.ts`), validated shared settings (`src/lib/settings.ts`), percentage display formatters (`src/lib/format.ts`), historical model metric helpers (`src/lib/modelMetrics.ts`), split analytics views (`src/features/analytics/ModelAnalytics.tsx`, `DatasetAnalytics.tsx`), custom model select (`src/components/ModelSelect.tsx`), external CSP-safe theme initializer (`public/theme-init.js`), brand logos (`public/logo-light.svg`, `public/logo.svg`, `public/favicon.svg`), and Vite dev proxy (`vite.config.ts`).
- `ai/` - LangGraph orchestrator (`orchestrator.py` with canonical action equivalence), agents, shared metrics & Beta(1, 1) uncertainty helper (`metrics.py`), and `litellm` gateway with 4-model fallback tracking, optional benchmark pacing/retries, and prompt-injection delimiters.
- `packages/schemas/` - Shared Pydantic/TypedDict state schemas with strict value and pattern bounds.
- `scripts/dataset/` - One-time Hugging Face → Supabase ingestion script (`ingest_to_supabase.py`) and isolated `requirements.txt`.
- `scripts/eval/` - Stratified 4-tier offline benchmark script (`benchmark_models.py`) writing summaries and JSON data directly to `docs/reports/`.
- `supabase/migrations/` - SQL schema, RLS policies, `service_role` grants, and RPC functions (`20261225000000_init_alos.sql`, `20261226000000_subject_id_constraints.sql`, `20261227000000_model_evaluations.sql`, `20261227010000_semantic_agreement.sql`).
- `docs/` - Documentation hub ([index](docs/README.md)), research notes ([research](docs/research/README.md)), and archived benchmark reports/data ([reports](docs/reports/README.md)).
- `vercel.json` - Single-project Vercel monorepo config (frontend build, API rewrites, `excludeFiles`, and `bom1` region).

<a id="prerequisites"></a>
## 🛠️ Prerequisites

- **Python 3.10+**
- **Node.js (v18+) & npm**
- **Supabase project** (region `ap-south-1` / Mumbai recommended to match Vercel `bom1`)
- **LLM API key(s)** (`MISTRAL_API_KEY` and/or `GROQ_API_KEY`; `OPENROUTER_API_KEY` is optional and not currently tied to any selectable model)

<a id="local-installation-setup"></a>
## 📦 Local Installation & Setup

1. **Clone the repository**:
   ```bash
   git clone <repo-url>
   cd adaptive-learning-orchestration-system
   ```

2. **Set up the Python environment**:
   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r apps/api/requirements.txt
   ```
   *(Install ingestion script dependencies only when running the Hugging Face loader:)*
   ```bash
   pip install -r scripts/dataset/requirements.txt
   ```

3. **Install frontend dependencies**:
   ```bash
   cd apps/web
   npm ci
   cd ../..
   ```

4. **Configure environment variables**:
   Copy `apps/api/.env.example` to `apps/api/.env` and fill in your values:
   ```env
   GROQ_API_KEY=your_groq_api_key
   MISTRAL_API_KEY=your_mistral_api_key
   OPENROUTER_API_KEY=your_openrouter_api_key

   SUPABASE_URL=https://<your-project-ref>.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=sb_secret_...

   # Same-origin works automatically; set explicit origin(s) for CORS (no /api or trailing slash)
   ALLOWED_ORIGINS="http://localhost:5173"

   # Use LiteLLM's bundled pricing map to avoid remote GitHub fetches & warnings on cold start
   LITELLM_LOCAL_MODEL_COST_MAP=True

   # Ingestion script ONLY (not required in Vercel)
   HF_TOKEN=your_hf_token
   HF_TARGET_REPO=your_aggregated_hf_repo
   ```
   > **Security note:** Use the Supabase **Secret key** (`sb_secret_...`, or legacy `service_role` key) only in `apps/api/.env` and Vercel server environment variables. Never expose it in `apps/web` or any `VITE_` variable. Keep legacy Supabase JWT keys disabled on new projects.

5. **Initialize Supabase schema**:
   Open **Supabase Dashboard → SQL Editor**, paste and run all four migrations in order:
   - [supabase/migrations/20261225000000_init_alos.sql](supabase/migrations/20261225000000_init_alos.sql) - creates `public.learner_states` and `public.session_logs` (with `session_token_hash` index), enables RLS with `service_role`-only grants, and adds `get_random_learner_id()` and `get_analytics_summary()` SQL RPCs.
   - [supabase/migrations/20261226000000_subject_id_constraints.sql](supabase/migrations/20261226000000_subject_id_constraints.sql) - adds `get_subject_id_max_length()` so Student ID validation dynamically matches `max(char_length(subject_id))` in your database *(defaults safely to `2-12` lowercase alphanumeric chars until applied; run `NOTIFY pgrst, 'reload schema';` if PostgREST reports `PGRST202` right after running it)*.
   - [supabase/migrations/20261227000000_model_evaluations.sql](supabase/migrations/20261227000000_model_evaluations.sql) - creates privacy-safe `public.model_evaluations` (no `subject_id`, `session_id`, or `session_token_hash`) and `get_model_accuracy_summary(p_source text)` RPC for historical cross-session model analytics (`all`, `live`, `benchmark`).
   - [supabase/migrations/20261227010000_semantic_agreement.sql](supabase/migrations/20261227010000_semantic_agreement.sql) - updates `get_model_accuracy_summary(p_source text)` to compute canonical semantic intent agreement (`LEARN ≈ REMEDIATE`, `PRACTICE ≈ REVISE`, `CHALLENGE ≈ ADVANCE`) non-destructively from stored action columns.

6. **Ingest EDNet learner states from Hugging Face into Supabase**:
   ```bash
   # Preview without writing
   python scripts/dataset/ingest_to_supabase.py --dry-run

   # Load from pre-aggregated HF_TARGET_REPO (fastest)
   python scripts/dataset/ingest_to_supabase.py --source hf_repo

   # Or stream directly from mgor/EDNet (kt1) without DuckDB/Pandas
   python scripts/dataset/ingest_to_supabase.py --source ednet --limit 50000
   ```
   *(Pass `--limit 0` with `--source ednet` for the full stream. Re-running is idempotent via `upsert` on `subject_id`.)*

<a id="running-locally"></a>
## 💻 Running Locally

Start both backend and frontend together using `start.py`:

```bash
python3 start.py
```

- **ALOS UI Dashboard**: [http://localhost:5173](http://localhost:5173)
- **Backend API Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **Health Check**: [http://localhost:8000/api/v1/health](http://localhost:8000/api/v1/health) *(minimal status: `"status": "ok"`, `"ai_providers_connected": "2/2"`, boolean flags in `"ai_providers"` for `groq`/`mistral`, and `"supabase_configured": true` — omits internal model lists, algorithms, and route maps)*

Press `Ctrl+C` to stop both servers gracefully.

<a id="deploying-to-vercel"></a>
## ☁️ Deploying to Vercel (Single Monorepo)

The repository is configured via `vercel.json` and `api/index.py` to deploy both the Vite SPA and FastAPI serverless API from a single Vercel project, pinned to **Mumbai (`bom1`)** to match Supabase (`ap-south-1`).

1. Push your changes to GitHub.
2. In [vercel.com/new](https://vercel.com/new), import the repository.
3. Leave **Root Directory** blank (`.`).
4. Add **Environment Variables** (Production & Preview):
   - **Secrets:** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `MISTRAL_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY` *(optional)*
   - **Config:**
     - `ALLOWED_ORIGINS=https://<your-app>.vercel.app` *(origin only — no `/api` or trailing slash)*
     - `LITELLM_LOCAL_MODEL_COST_MAP=True` *(skips remote GitHub cost-map fetch on cold starts)*
   - *(`HF_TOKEN`, `HF_TARGET_REPO`, and `VITE_API_URL` are not needed in Vercel.)*
5. Click **Deploy** (redeploy after any env var change so it takes effect).
6. Verify `https://<your-app>.vercel.app/api/v1/health`:
   - Confirm minimal JSON (`"status": "ok"`, `"ai_providers_connected": "2/2"`, `"ai_providers": {"groq": true, "mistral": true}`, `"supabase_configured": true`) and `x-vercel-id` starting with `bom1::`.
   - Confirm CORS allows your domain (`curl -i -H "Origin: https://<your-app>.vercel.app" https://<your-app>.vercel.app/api/v1/health` shows `access-control-allow-origin`) and omits that header for unrelated origins (e.g., `https://evil.example.com`).

<a id="key-features"></a>
## 🧩 Key Features

- **Real-Time Orchestration & Telemetry**: Watch agents propose and negotiate interventions live on the Diagnostics Dashboard with syntax-highlighted JSON state, a labeled `Randomize` button (`get_random_learner_id()`), agent proposal threshold filtering badges, and a responsive **Execution Details** grid displaying the actual model(s) used per step, full fallback chain when failover occurs, active confidence threshold, verbose logging state, log cap, and filtered agents.
- **Strict Input Validation & Hardened API (OWASP API 2023 / Web 2025)**: Student IDs are restricted to lowercase alphanumeric characters bounded dynamically by `get_subject_id_max_length()` (fallback `2-12`). Unknown IDs return explicit `404` errors with **zero** fabricated records or false session logs. `POST /api/v1/decisions` re-verifies `X-Subject-Id` against Supabase, allowlists models, rejects non-finite (`NaN`/`Inf`) thresholds, caps request payloads at `16 KB` (`413`), and applies per-IP sliding-window rate limiting (`429` + `Retry-After`: `15/min` decisions, `60/min` logs, `120/min` reads; per warm serverless instance). Malformed `X-Session-Token` headers return `401`, `litellm.completion` enforces a `25s` timeout, `SUPABASE_URL` requires `https://` outside localhost, and `/docs`, `/redoc`, and `/openapi.json` are disabled when `VERCEL_ENV=production` (unless `ENABLE_API_DOCS=true`). `vercel.json` and API middleware set strict security headers (`nosniff`, `DENY`, `strict-origin-when-cross-origin`, `Permissions-Policy`, `COOP`, `Cache-Control: no-store` on dynamic routes) plus a strict Content-Security-Policy (`script-src 'self'`, `connect-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`).
- **Split Analytics & Historical Model Accuracy**:
  - **Analytics → Models** (`/analytics/models`, `GET /api/v1/analytics/models?source=all|live|benchmark`): historical cross-session model accuracy, primary success, validation pass, average confidence, semantic agreement, fallback rate, and latency across `public.model_evaluations` (with `All / Live / Benchmark` filtering, horizontal grouped bars on mobile, explicit dark-mode tooltip/legend contrast, and suppressed SVG tap/focus outlines).
  - **Analytics → Dataset** (`/analytics/dataset`, `GET /api/v1/analytics/dataset`): global EDNet student accuracy, learner tier breakdown (2×2 grid on mobile, 4-column on desktop), and a theme-aware, mobile-responsive radar chart aggregated directly in Postgres via SQL RPC.
  - All backend ratios stay in `[0.0, 1.0]` decimal form while the frontend uniformly formats mastery, uncertainty, confidence, threshold, and accuracy values as percentages.
- **Sample-Size-Aware Uncertainty**: Computes learner uncertainty using normalized **Beta(1, 1) posterior standard deviation** over `(correct_answers, total_questions)` (`n=0 → 100%`, `1/1 → 82%`, `8/10 → 42%`, `80/100 → 14%`), avoiding false certainty on sparse interaction histories.
- **Canonical Action Equivalence**: `deterministic_validator` maps semantically equivalent actions (`LEARN ≈ REMEDIATE`, `PRACTICE ≈ REVISE`, `CHALLENGE ≈ ADVANCE`) so agreeing agents resolve directly as `PASSED` without triggering unnecessary conflict-mediation LLM calls.
- **Per-Tab Isolated Session Logs**: Each browser tab gets a fresh `SYS-IDLE` ready state (`System ready. Waiting for student evaluation.`), then mints a 6-char display ID (`ALO-SES-XXXXXX`) paired with a 128-bit secret token stored in `sessionStorage` with matching sage active indicators in both the sidebar and Session Logs header. Supabase stores only the SHA-256 hash (`session_token_hash`). Queries respect the configured log display cap (`?limit=1..1000`, default `100`), logs render as a data table on desktop and stacked cards on mobile, refreshing keeps the same session, and opening a new tab starts a completely isolated session.
- **Real Dynamic Configuration**: Every setting is enforced end-to-end and reported in logs and telemetry: custom accessible model selector (`Default`, `Fast`, `Capable`, `Balanced`), live backend API key warning in Settings (shown only when `MISTRAL_API_KEY` or `GROQ_API_KEY` is missing from the backend environment, explicitly listing the missing env var(s) via `/api/v1/health`'s `ai_providers` flags), active `confidenceThreshold` filtering in the LangGraph validator, real `verbose` vs concise logging toggle, editable `maxContextLogs` (`1-1000`, default `100`), and a locked **Default Subject ID** (`u63386`) protected from `localStorage` tampering.

---

<a id="academic-provenance-license-legal-notice"></a>
## 📜 Academic Provenance, License & Legal Notice

**Adaptive Learning Orchestration System (ALOS)** is an original, bonafide research project carried out by **Diptodeep Biswas** under faculty supervision at the **University of Engineering & Management (UEM), Kolkata**, as part of the **B.Tech in Computer Science and Engineering (Internet of Things, Cyber Security & Blockchain Technology)** program (Academic Session `2026-2027`). Official certification and institutional identifiers are held separately and available upon legitimate academic or legal request.

> **Public Audit & Transparency Notice:** This codebase is intentionally made public **solely for auditing, academic evaluation, and research transparency**. Public visibility does **not** grant an open-source license. Copying, redistributing, modifying, deploying, plagiarizing, or claiming this research work or its codebase as your own without prior written permission is strictly prohibited and may result in civil remedies, platform takedown action, academic misconduct reporting, and other applicable legal action under the **Copyright Act, 1957 (India)** and applicable international copyright laws.
>
> Third-party libraries and external datasets (such as EDNet) remain governed by their respective licenses. See the full custom [LICENSE](LICENSE) for complete terms and permitted citation rules.

<p align="center">
  <sub>© 2026 Diptodeep Biswas · All Rights Reserved.</sub>
</p>
