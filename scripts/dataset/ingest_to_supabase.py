#!/usr/bin/env python3
"""
Ingest aggregated EDNet learner mastery states from Hugging Face into Supabase.

Supports two sources (zero DuckDB / zero Pandas required):
  1. hf_repo: Load pre-aggregated rows from HF_TARGET_REPO (requires HF_TOKEN).
  2. ednet:   Stream mgor/EDNet (kt1) directly and aggregate in pure Python.

Usage examples:
  python scripts/dataset/ingest_to_supabase.py
  python scripts/dataset/ingest_to_supabase.py --source hf_repo
  python scripts/dataset/ingest_to_supabase.py --source ednet --limit 50000
  python scripts/dataset/ingest_to_supabase.py --source ednet --limit 0 --batch-size 500
  python scripts/dataset/ingest_to_supabase.py --dry-run
"""

from __future__ import annotations

import argparse
from collections import defaultdict
from datetime import datetime, timezone
import os
from pathlib import Path
from typing import Iterable

from datasets import load_dataset
from dotenv import load_dotenv
from supabase import create_client

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
load_dotenv(ROOT_DIR / "apps" / "api" / ".env")


def _to_bool(value: object) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return bool(value)
    if isinstance(value, str):
        return value.strip().lower() in {"1", "true", "yes", "t"}
    return False


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def load_from_hf_repo(repo_id: str, token: str | None) -> list[dict]:
    print(f"Fetching pre-aggregated dataset from Hugging Face repo: {repo_id}")
    ds = load_dataset(repo_id, split="train", token=token)
    timestamp = _now_iso()
    rows: list[dict] = []

    for item in ds:
        subject_id = str(item["subject_id"])
        total_questions = int(item.get("total_questions", 0))
        correct_answers = int(item.get("correct_answers", 0))
        mastery_score = float(item.get("mastery_score", 0.0))
        mastery_score = max(0.0, min(1.0, round(mastery_score, 4)))
        last_question_id = str(item.get("last_question_id") or "unknown")

        rows.append(
            {
                "subject_id": subject_id,
                "total_questions": total_questions,
                "correct_answers": correct_answers,
                "mastery_score": mastery_score,
                "last_question_id": last_question_id,
                "updated_at": timestamp,
            }
        )

    print(f"Loaded {len(rows)} aggregated student records from {repo_id}.")
    return rows


def load_from_ednet_stream(limit: int, token: str | None) -> list[dict]:
    print("Streaming mgor/EDNet (kt1) from Hugging Face...")
    ds = load_dataset(
        "mgor/EDNet",
        name="kt1",
        split="train",
        streaming=True,
        token=token,
    )

    stats: dict[str, list] = defaultdict(lambda: [0, 0, "unknown"])
    processed = 0

    for item in ds:
        subject_id = str(item["subject_id"])
        is_correct = _to_bool(item.get("is_correct"))
        question_id = str(item.get("question_id") or "unknown")

        entry = stats[subject_id]
        entry[0] += 1
        if is_correct:
            entry[1] += 1
        if question_id > entry[2] or entry[2] == "unknown":
            entry[2] = question_id

        processed += 1
        if processed % 10000 == 0:
            print(f"Streamed {processed} interactions ({len(stats)} unique students)...")
        if limit > 0 and processed >= limit:
            break

    timestamp = _now_iso()
    rows = [
        {
            "subject_id": subject_id,
            "total_questions": total,
            "correct_answers": correct,
            "mastery_score": round(correct / total, 4) if total > 0 else 0.0,
            "last_question_id": last_qid,
            "updated_at": timestamp,
        }
        for subject_id, (total, correct, last_qid) in stats.items()
    ]

    print(f"Aggregated {len(rows)} unique students from {processed} interactions.")
    return rows


def batched(items: list[dict], size: int) -> Iterable[list[dict]]:
    for i in range(0, len(items), size):
        yield items[i : i + size]


def upsert_to_supabase(rows: list[dict], batch_size: int) -> None:
    supabase_url = os.getenv("SUPABASE_URL")
    supabase_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY") or os.getenv("SUPABASE_KEY")

    if not supabase_url or not supabase_key:
        raise SystemExit(
            "ERROR: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set "
            "(in apps/api/.env or environment)."
        )

    client = create_client(supabase_url, supabase_key)
    total = len(rows)
    written = 0

    print(f"Upserting {total} learner_states rows into Supabase (batch size={batch_size})...")
    for chunk in batched(rows, batch_size):
        client.table("learner_states").upsert(chunk, on_conflict="subject_id").execute()
        written += len(chunk)
        print(f"Upserted {written}/{total} rows...")

    print(f"Done. {written} learner states are now available in Supabase.")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Ingest EDNet learner states from Hugging Face into Supabase."
    )
    parser.add_argument(
        "--source",
        choices=["auto", "hf_repo", "ednet"],
        default="auto",
        help="auto uses HF_TARGET_REPO if configured, otherwise streams mgor/EDNet.",
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=50000,
        help="Max interactions to stream when using --source ednet (0 = full dataset).",
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=500,
        help="Number of rows per Supabase upsert request.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Fetch and aggregate only; do not write to Supabase.",
    )
    args = parser.parse_args()

    hf_token = os.getenv("HF_TOKEN") or None
    hf_repo = os.getenv("HF_TARGET_REPO") or None

    source = args.source
    if source == "auto":
        source = "hf_repo" if (hf_repo and hf_token) else "ednet"

    if source == "hf_repo":
        if not hf_repo:
            raise SystemExit("ERROR: HF_TARGET_REPO is required for --source hf_repo.")
        rows = load_from_hf_repo(hf_repo, hf_token)
    else:
        rows = load_from_ednet_stream(args.limit, hf_token)

    if not rows:
        print("No rows fetched. Nothing to upsert.")
        return

    if args.dry_run:
        print(f"Dry run complete. Sample (first 3 of {len(rows)}):")
        for row in rows[:3]:
            print(" ", row)
        return

    upsert_to_supabase(rows, batch_size=max(1, args.batch_size))


if __name__ == "__main__":
    main()
