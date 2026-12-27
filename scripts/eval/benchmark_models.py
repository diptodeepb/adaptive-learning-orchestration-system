#!/usr/bin/env python3
"""Stratified offline benchmark suite for ALOS models.

Evaluates configured LLM models over a deterministic stratified sample of real
EDNet learners spanning all 4 pedagogical rule tiers (`assess`, `learn`,
`practice`, `challenge`) using the exact production LangGraph orchestrator.

By default, fallback is disabled (`disable_fallback=True`) and every LLM call
is spaced with provider-aware rate-limit pacing + automatic 429 retries so each
model is measured strictly on its own responses (zero cross-model spillover).

Examples:
    # Fast smoke test (8 learners across 4 tiers, local report only)
    python scripts/eval/benchmark_models.py --per-cohort 2

    # Clean baseline run saved to Supabase `public.model_evaluations`
    python scripts/eval/benchmark_models.py --per-cohort 5 --run-id EXP-BASELINE-01 --save-db

    # Evaluate a single model or threshold ablation
    python scripts/eval/benchmark_models.py --per-cohort 5 --threshold 0.90 --run-id EXP-THRESH-90 --save-db
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import statistics
import sys
import time
from pathlib import Path

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

load_dotenv(REPO_ROOT / "apps" / "api" / ".env")

from ai.metrics import build_model_evaluation_row  # noqa: E402
from ai.orchestrator import orchestrator_app  # noqa: E402
from apps.api.data_service import (  # noqa: E402
    fetch_stratified_learners,
    insert_model_evaluations_batch,
)
from packages.schemas.state import LearnerState  # noqa: E402

DEFAULT_MODELS = [
    "groq/qwen/qwen3.8-27b",
    "groq/openai/gpt-oss-20b",
    "groq/openai/gpt-oss-120b",
    "mistral/ministral-14b-latest",
]

# Minimum spacing between EVERY individual LLM call (including orchestrator conflict calls)
PROVIDER_MIN_INTERVAL_MS = {
    "mistral/": 31000,                  # 2 RPM free-tier limit (verified via x-ratelimit-limit-req-minute: 2)
    "groq/openai/gpt-oss-120b": 6500,   # 10 RPM free-tier limit
    "groq/openai/gpt-oss-20b": 2500,
    "groq/qwen/qwen3.8-27b": 6500,      # Safe pacing for Groq 10 RPM free-tier limit
}

REPORTS_DATA_DIR = REPO_ROOT / "docs" / "reports" / "data"
REPORTS_SUMMARIES_DIR = REPO_ROOT / "docs" / "reports" / "summaries"


def default_interval_ms(model_id: str) -> int:
    for prefix, ms in PROVIDER_MIN_INTERVAL_MS.items():
        if model_id.startswith(prefix):
            return ms
    return 3000


def percentile(values: list[float], p: float) -> float | None:
    if not values:
        return None
    sorted_vals = sorted(values)
    rank = (len(sorted_vals) - 1) * (p / 100.0)
    low = math.floor(rank)
    high = math.ceil(rank)
    if low == high:
        return round(sorted_vals[low], 1)
    weight = rank - low
    return round(sorted_vals[low] * (1.0 - weight) + sorted_vals[high] * weight, 1)


def pct(num: int, den: int) -> str:
    if den <= 0:
        return "—"
    return f"{round((num / den) * 100.0, 1)}%"


def summarize_model(model_id: str, rows: list[dict], retries: int) -> dict:
    total = len(rows)
    rule_checked = [r for r in rows if r["rule_consistent"] is not None]
    rule_correct = sum(1 for r in rule_checked if r["rule_consistent"] is True)
    primary_hits = sum(
        1 for r in rows if r["actual_model"] == model_id and not r["used_fallback"]
    )
    validation_passed = sum(1 for r in rows if r["validation_passed"] is True)
    agree_checked = [r for r in rows if r["agents_agreed"] is not None]
    agreements = sum(1 for r in agree_checked if r["agents_agreed"] is True)
    fallback_runs = sum(1 for r in rows if r["used_fallback"] is True)
    heuristic_runs = sum(1 for r in rows if r["used_heuristic"] is True)
    confs = [
        float(r["pedagogical_confidence"])
        for r in rows
        if r["pedagogical_confidence"] is not None
    ]
    latencies = [float(r["latency_ms"]) for r in rows if r["latency_ms"] is not None]

    return {
        "modelId": model_id,
        "runs": total,
        "ruleAccuracy": round(rule_correct / len(rule_checked), 4) if rule_checked else None,
        "primarySuccess": round(primary_hits / total, 4) if total else None,
        "validationPass": round(validation_passed / total, 4) if total else None,
        "avgConfidence": round(statistics.mean(confs), 4) if confs else None,
        "agreement": round(agreements / len(agree_checked), 4) if agree_checked else None,
        "fallbackRate": round(fallback_runs / total, 4) if total else None,
        "heuristicFallbackRuns": heuristic_runs,
        "rateLimitRetries": retries,
        "avgLatencyMs": round(statistics.mean(latencies), 1) if latencies else None,
        "p50LatencyMs": percentile(latencies, 50),
        "p95LatencyMs": percentile(latencies, 95),
        "_counts": {
            "rule_correct": rule_correct,
            "rule_checked": len(rule_checked),
            "primary_hits": primary_hits,
            "validation_passed": validation_passed,
            "agreements": agreements,
            "agreement_checked": len(agree_checked),
            "fallback_runs": fallback_runs,
        },
    }


def render_markdown(
    run_id: str,
    threshold: float,
    seed: int,
    sample_size: int,
    allow_fallback: bool,
    summaries: list[dict],
) -> str:
    mode = "Fallback enabled" if allow_fallback else "Isolated (no cross-model fallback)"
    lines = [
        f"# ALOS Model Benchmark — `{run_id}`",
        "",
        f"- **Generated (UTC):** {dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')}",
        f"- **Stratified sample size:** {sample_size} learners across 4 rule tiers (seed `{seed}`)",
        f"- **Confidence threshold:** {round(threshold * 100)}%",
        f"- **Mode:** {mode}",
        "",
        "| Model | Runs | Rule Acc | Primary Success | Validation Pass | Avg Conf | Agreement | Fallback | Heuristic | Retries | p50 | p95 |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for s in summaries:
        c = s["_counts"]
        avg_conf = f"{round(s['avgConfidence'] * 100, 1)}%" if s["avgConfidence"] is not None else "—"
        p50 = f"{s['p50LatencyMs']} ms" if s["p50LatencyMs"] is not None else "—"
        p95 = f"{s['p95LatencyMs']} ms" if s["p95LatencyMs"] is not None else "—"
        lines.append(
            f"| `{s['modelId']}` | {s['runs']} | {pct(c['rule_correct'], c['rule_checked'])} | "
            f"{pct(c['primary_hits'], s['runs'])} | {pct(c['validation_passed'], s['runs'])} | "
            f"{avg_conf} | {pct(c['agreements'], c['agreement_checked'])} | "
            f"{pct(c['fallback_runs'], s['runs'])} | {s['heuristicFallbackRuns']} | "
            f"{s['rateLimitRetries']} | {p50} | {p95} |"
        )
    lines.append("")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description="Run stratified ALOS model benchmark.")
    parser.add_argument(
        "--models",
        nargs="+",
        default=DEFAULT_MODELS,
        help="LiteLLM model IDs to evaluate.",
    )
    parser.add_argument(
        "--per-cohort",
        type=int,
        default=2,
        help="Learners per rule tier (`assess`, `learn`, `practice`, `challenge`). Total = 4x.",
    )
    parser.add_argument("--seed", type=int, default=42, help="Sampling seed for reproducibility.")
    parser.add_argument(
        "--threshold",
        type=float,
        default=0.70,
        help="Confidence threshold in [0.0, 1.0].",
    )
    parser.add_argument(
        "--run-id",
        type=str,
        default=None,
        help="Label for this experiment run (e.g., EXP-BASELINE-01).",
    )
    parser.add_argument(
        "--min-interval-ms",
        type=int,
        default=None,
        help="Override minimum ms between EVERY LLM call (defaults to provider-safe pacing).",
    )
    parser.add_argument(
        "--rate-limit-retries",
        type=int,
        default=4,
        help="Number of backoff retries per call on HTTP 429 rate-limit errors.",
    )
    parser.add_argument(
        "--allow-fallback",
        action="store_true",
        help="Allow cross-model fallback during benchmark (disabled by default for clean isolation).",
    )
    parser.add_argument(
        "--save-db",
        action="store_true",
        help="Insert benchmark rows into Supabase `public.model_evaluations`.",
    )
    args = parser.parse_args()

    threshold = max(0.0, min(1.0, float(args.threshold)))
    timestamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%d-%H%M%S")
    run_id = args.run_id or f"EXP-{timestamp}"

    print(f"Sampling {args.per_cohort} learners per rule tier (seed={args.seed})...")
    learners = fetch_stratified_learners(per_cohort=args.per_cohort, seed=args.seed)
    if not learners:
        print("ERROR: No learners returned from Supabase `public.learner_states`.")
        return 1

    tier_counts: dict[str, list[float]] = {}
    for item in learners:
        tier_counts.setdefault(item["cohort"], []).append(item["mastery"])
    tier_summary = ", ".join(
        f"{name}={len(vals)} ({round(min(vals)*100)}%-{round(max(vals)*100)}%)"
        for name, vals in tier_counts.items()
    )
    print(f"Loaded {len(learners)} stratified learners [{tier_summary}]. Starting `{run_id}`...")

    all_rows: list[dict] = []
    summaries: list[dict] = []

    for model_id in args.models:
        model_rows: list[dict] = []
        interval_ms = (
            args.min_interval_ms
            if args.min_interval_ms is not None
            else default_interval_ms(model_id)
        )
        shared_last_call: float | None = None
        total_retries = 0
        print(
            f"\n=== Evaluating {model_id} ({len(learners)} learners, "
            f"min_interval={interval_ms}ms, retries={args.rate_limit_retries}, "
            f"fallback={'ON' if args.allow_fallback else 'OFF'}) ==="
        )
        for idx, item in enumerate(learners, start=1):
            state = LearnerState(
                mastery=item["mastery"],
                uncertainty=item["uncertainty"],
                concept_id=item["concept_id"],
            )
            settings = {
                "model": model_id,
                "confidence_threshold": threshold,
                "disable_fallback": not args.allow_fallback,
                "min_call_interval_ms": interval_ms,
                "rate_limit_retries": args.rate_limit_retries,
                "models_used": {},
                "models_attempted": {},
                "llm_call_ms_total": 0.0,
                "rate_limit_retry_count": 0,
            }
            if shared_last_call is not None:
                settings["_last_llm_call_monotonic"] = shared_last_call

            initial_state = {
                "learner_state": state,
                "proposals": [],
                "final_action": "",
                "validation_status": "",
                "settings": settings,
                "filtered_agents": [],
                "models_used": {},
                "models_attempted": {},
            }
            started = time.perf_counter()
            result = orchestrator_app.invoke(initial_state)
            wall_ms = (time.perf_counter() - started) * 1000.0
            shared_last_call = settings.get("_last_llm_call_monotonic")
            retries_used = int(settings.get("rate_limit_retry_count") or 0)
            total_retries += retries_used
            call_ms = float(settings.get("llm_call_ms_total") or 0.0)
            latency_ms = call_ms if call_ms > 0.0 else wall_ms

            row = build_model_evaluation_row(
                source="benchmark",
                run_id=run_id,
                requested_model=model_id,
                learner_state=state,
                confidence_threshold=threshold,
                proposals=result["proposals"],
                final_action=result["final_action"],
                validation_status=result["validation_status"],
                models_used=dict(result.get("models_used", {})),
                models_attempted={
                    k: list(v) for k, v in result.get("models_attempted", {}).items()
                },
                latency_ms=latency_ms,
            )
            model_rows.append(row)
            all_rows.append(row)
            status_tag = (
                "OK"
                if row["rule_consistent"]
                else ("WARN" if row["rule_consistent"] is False else "N/A")
            )
            retry_note = f" retries={retries_used}" if retries_used else ""
            print(
                f"  [{idx:02d}/{len(learners):02d}] {item['cohort']:9s} "
                f"mastery={round(item['mastery'] * 100):3d}% -> {row['pedagogical_action'] or 'NONE':9s} "
                f"actual={row['actual_model']} rule={status_tag} {round(latency_ms)}ms{retry_note}"
            )

        summaries.append(summarize_model(model_id, model_rows, total_retries))

    REPORTS_DATA_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_SUMMARIES_DIR.mkdir(parents=True, exist_ok=True)
    clean_summaries = [
        {k: v for k, v in s.items() if not k.startswith("_")} for s in summaries
    ]
    md_text = render_markdown(
        run_id, threshold, args.seed, len(learners), args.allow_fallback, summaries
    )

    json_path = REPORTS_DATA_DIR / f"{run_id}.json"
    md_path = REPORTS_SUMMARIES_DIR / f"{run_id}.md"
    json_path.write_text(
        json.dumps(
            {
                "run_id": run_id,
                "seed": args.seed,
                "per_cohort": args.per_cohort,
                "sample_size": len(learners),
                "threshold": threshold,
                "allow_fallback": args.allow_fallback,
                "summary": clean_summaries,
                "rows": all_rows,
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    md_path.write_text(md_text, encoding="utf-8")

    print("\n" + md_text)
    print(f"Saved JSON report: {json_path}")
    print(f"Saved Markdown report: {md_path}")

    if args.save_db:
        inserted = insert_model_evaluations_batch(all_rows)
        print(f"Inserted {inserted} benchmark rows into Supabase `public.model_evaluations`.")
    else:
        print("Skipped DB insert (pass --save-db to persist rows for Analytics).")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
