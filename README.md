<div align="center">
  <img src="apps/web/public/logo.svg" alt="ALOS Logo" width="96" height="96" />
  <h1>ALOS: Adaptive Learning Orchestration System</h1>
  <p>
    An intelligent, multi-agent platform designed to orchestrate pedagogical interventions based on learner mastery and system uncertainty, utilizing the EDNet dataset.
  </p>
  <p>
    This research project leverages a deterministic statistical agent alongside a dynamic LLM Gateway to negotiate learning strategies in real-time. It resolves pedagogical conflicts dynamically using a LangGraph state machine.
  </p>
</div>

---

## 🚀 Technology Stack

- **Backend**: [FastAPI](https://fastapi.tiangolo.com/) & [LangGraph](https://python.langchain.com/v0.1/docs/langgraph/) (stateful multi-agent workflows), served via Vercel Python Functions in production (`api/index.py`).
- **Database**: [Supabase](https://supabase.com/) (Postgres) storing pre-aggregated learner states (`learner_states`) and token-scoped orchestration logs (`session_logs`) with Row Level Security locked down to `service_role`.
- **LLM Gateway**: `litellm` with **Mistral (`open-mistral-nemo`) as primary**, automatically falling back to Groq (`llama-3.3-70b-versatile` → `llama-3.1-8b-instant`) for both pedagogical reasoning and conflict resolution when rate-limited or unavailable.
- **Frontend**: React (SPA), Vite, and [Tailwind CSS v3](https://tailwindcss.com/) with a tactile 3D monochrome UI (cream light mode with ink outlines and all-black dark mode with warm cream accents), `IBM Plex Sans`/`Mono` typography, persistent theme toggle, responsive mobile views, and `/api` proxying for same-origin requests.
- **Data Pipeline**: Standalone Hugging Face → Supabase ingestion script (`scripts/dataset/ingest_to_supabase.py`) supporting both pre-aggregated repos and direct `mgor/EDNet` streaming.

## 🧠 System Architecture

The core orchestration loop runs on LangGraph and processes a `LearnerState` through a multi-agent pipeline:

1. **Knowledge Agent**: Deterministic agent recommending actions (e.g., `LEARN`, `PRACTICE`, `CHALLENGE`) based on statistical mastery thresholds.
2. **Pedagogical Agent**: LLM-powered reasoning engine evaluating learner telemetry to output a structured pedagogical JSON proposal.
3. **Orchestrator Gateway**: State machine node resolving disagreements between agents using LLM mediation and confidence heuristics.

### Repository Layout

- `api/index.py` - Vercel serverless entrypoint exposing the FastAPI app from the repo root.
- `apps/api/` - FastAPI routes (`main.py`), Supabase client (`supabase_client.py`), data service (`data_service.py`), and lean runtime `requirements.txt`.
- `apps/web/` - React + Vite dashboard with relative `/api/v1/...` requests (`src/lib/api.ts`) and Vite dev proxy (`vite.config.ts`).
- `ai/` - LangGraph orchestrator, agents, and `litellm` gateway.
- `packages/schemas/` - Shared Pydantic/TypedDict state schemas.
- `scripts/dataset/` - One-time Hugging Face → Supabase ingestion script (`ingest_to_supabase.py`) and isolated `requirements.txt`.
- `supabase/migrations/` - SQL schema, RLS policies, `service_role` grants, and RPC functions (`20261225000000_init_alos.sql`).
- `vercel.json` - Single-project Vercel monorepo config (frontend build, API rewrites, `excludeFiles`, and `bom1` region).

## 🛠️ Prerequisites

- **Python 3.10+**
- **Node.js (v18+) & npm**
- **Supabase project** (region `ap-south-1` / Mumbai recommended to match Vercel `bom1`)
- **LLM API key(s)** (Mistral, Groq, and/or OpenRouter)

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

   # Optional: silences LiteLLM's startup GitHub pricing-map fetch
   LITELLM_LOCAL_MODEL_COST_MAP=True

   # Ingestion script ONLY (not required in Vercel)
   HF_TOKEN=your_hf_token
   HF_TARGET_REPO=your_aggregated_hf_repo
   ```
   > **Security note:** Use the Supabase **Secret key** (`sb_secret_...`, or legacy `service_role` key) only in `apps/api/.env` and Vercel server environment variables. Never expose it in `apps/web` or any `VITE_` variable. Keep legacy Supabase JWT keys disabled on new projects.

5. **Initialize Supabase schema**:
   Open **Supabase Dashboard → SQL Editor**, paste and run [supabase/migrations/20261225000000_init_alos.sql](supabase/migrations/20261225000000_init_alos.sql).
   This creates:
   - `public.learner_states` and `public.session_logs` (with `session_token_hash` index)
   - RLS enabled + explicit `service_role`-only table/sequence grants
   - `get_random_learner_id()` and `get_analytics_summary()` SQL RPCs (bypasses the 1,000-row Data API cap)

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

## 💻 Running Locally

Start both backend and frontend together using `start.py`:

```bash
python3 start.py
```

- **ALOS UI Dashboard**: [http://localhost:5173](http://localhost:5173)
- **Backend API Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **Health Check**: [http://localhost:8000/api/v1/health](http://localhost:8000/api/v1/health) *(returns `"ai_providers_connected": "X/3"` and `"supabase_configured": true`)*

Press `Ctrl+C` to stop both servers gracefully.

## ☁️ Deploying to Vercel (Single Monorepo)

The repository is configured via `vercel.json` and `api/index.py` to deploy both the Vite SPA and FastAPI serverless API from a single Vercel project, pinned to **Mumbai (`bom1`)** to match Supabase (`ap-south-1`).

1. Push your changes to GitHub.
2. In [vercel.com/new](https://vercel.com/new), import the repository.
3. Leave **Root Directory** blank (`.`).
4. Add **Environment Variables** (Production & Preview):
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `MISTRAL_API_KEY`
   - `GROQ_API_KEY`
   - `OPENROUTER_API_KEY` *(optional)*
   - `LITELLM_LOCAL_MODEL_COST_MAP=True` *(optional, avoids remote fetch timeout warnings & speeds up cold starts)*
   - *(`HF_TOKEN`, `HF_TARGET_REPO`, and `VITE_API_URL` are not needed in Vercel.)*
5. Click **Deploy**.
6. Verify `https://<your-app>.vercel.app/api/v1/health`:
   - Confirm `"ai_providers_connected"` (e.g. `"3/3"`) and `"supabase_configured": true`.
   - Check the `x-vercel-id` response header starts with `bom1::`.

## 🧩 Key Features

- **Real-Time Orchestration**: Watch agents propose and negotiate interventions live on the Diagnostics Dashboard. Each new tab automatically selects a randomized EDNet student from Supabase via `get_random_learner_id()` (scoped to `sessionStorage`, falling back to the configured *Default Subject ID* if unreachable).
- **EDNet Analytics**: Global accuracy, learner level breakdown, and a theme-aware, mobile-responsive radar chart aggregated directly in Postgres via SQL RPC.
- **Per-Tab Isolated Session Logs**: Each browser tab gets a fresh `SYS-IDLE` ready state (`System ready. Waiting for student evaluation.`), then mints a 6-char display ID (`ALO-SES-XXXXXX`) paired with a 128-bit secret token stored in `sessionStorage`. Supabase stores only the SHA-256 hash (`session_token_hash`). Logs render as a data table on desktop and stacked cards on mobile; refreshing keeps the same session, and opening a new tab starts a completely isolated session.
- **Dynamic Configuration**: Adjust LLM routing, confidence thresholds, fallback student ID, and tracing preferences in a mobile-responsive Settings panel.

---

## 📜 Academic Provenance, License & Legal Notice

**Adaptive Learning Orchestration System (ALOS)** is an original, bonafide research project carried out by **Diptodeep Biswas** under faculty supervision at the **University of Engineering & Management (UEM), Kolkata**, as part of the **B.Tech in Computer Science and Engineering (Internet of Things, Cyber Security & Blockchain Technology)** program (Academic Session `2026-2027`). Official certification and institutional identifiers are held separately and available upon legitimate academic or legal request.

> **Public Audit & Transparency Notice:** This codebase is intentionally made public **solely for auditing, academic evaluation, and research transparency**. Public visibility does **not** grant an open-source license. Copying, redistributing, modifying, deploying, plagiarizing, or claiming this research work or its codebase as your own without prior written permission is strictly prohibited and may result in civil remedies, platform takedown action, academic misconduct reporting, and other applicable legal action under the **Copyright Act, 1957 (India)** and applicable international copyright laws.
>
> Third-party libraries and external datasets (such as EDNet) remain governed by their respective licenses. See the full custom [LICENSE](LICENSE) for complete terms and permitted citation rules.

<p align="center">
  <sub>© 2026 Diptodeep Biswas · All Rights Reserved.</sub>
</p>
