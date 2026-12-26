# ALOS Research Documentation

Working technical and research notes for the **Adaptive Learning Orchestration System (ALOS)** (B.Tech CSE — IoT, Cyber Security & Blockchain Technology, UEM Kolkata, Academic Session `2026-2027`).

> **Integrity note:** Everything in this directory distinguishes strictly between **implemented behavior** (verified in code), **observed behavior** (directly witnessed during runs), and **planned / unmeasured work**. No synthetic benchmark results are included.

## Contents

| File | Purpose |
| --- | --- |
| [architecture.md](architecture.md) | LangGraph state machine, API boundaries, Supabase RLS schema, and security controls |
| [models.md](models.md) | LLM Gateway routing, 3-model fallback chain, provider deprecations, and prompt safety |
| [datasets.md](datasets.md) | EDNet (`kt1`) ingestion pipeline, aggregation formulas, SQL RPCs, and data limitations |
| [evaluation.md](evaluation.md) | Evaluation protocol, tracked runtime signals, experiment table (pending runs), and roadmap |
| [observations.md](observations.md) | Repo-wide engineering evolution (from git history), trade-offs, and live runtime observations |
