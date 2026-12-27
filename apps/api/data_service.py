import time
from ai.metrics import compute_sample_aware_uncertainty
from packages.schemas.state import LearnerState
from apps.api.supabase_client import get_supabase_client

SUBJECT_ID_MIN_LENGTH = 2
DEFAULT_SUBJECT_ID_MAX_LENGTH = 12
SUBJECT_ID_HARD_CAP = 32
_MAX_LEN_CACHE_TTL_SECONDS = 300.0
_MAX_LEN_FALLBACK_TTL_SECONDS = 60.0
_cached_max_len: int | None = None
_cached_max_len_expires_at: float = 0.0
_MODEL_EVAL_MISSING_TTL_SECONDS = 60.0
_model_eval_rpc_disabled_until: float = 0.0


def get_subject_id_max_length() -> int:
    """Return max(char_length(subject_id)) from Supabase (cached), defaulting to 12."""
    global _cached_max_len, _cached_max_len_expires_at

    now = time.monotonic()
    if _cached_max_len is not None and now < _cached_max_len_expires_at:
        return _cached_max_len

    client = get_supabase_client()
    if client is not None:
        try:
            response = client.rpc("get_subject_id_max_length").execute()
            raw_val = response.data if response else None
            if isinstance(raw_val, list):
                raw_val = raw_val[0] if raw_val else None
            if raw_val is not None:
                parsed = int(raw_val)
                clamped = max(SUBJECT_ID_MIN_LENGTH, min(parsed, SUBJECT_ID_HARD_CAP))
                _cached_max_len = clamped
                _cached_max_len_expires_at = now + _MAX_LEN_CACHE_TTL_SECONDS
                return clamped
        except Exception as e:
            print(f"WARNING: Failed to fetch max subject_id length from Supabase: {e}")

    # Short negative cache so unmigrated DBs don't incur an extra failing RPC per request
    _cached_max_len = DEFAULT_SUBJECT_ID_MAX_LENGTH
    _cached_max_len_expires_at = now + _MAX_LEN_FALLBACK_TTL_SECONDS
    return DEFAULT_SUBJECT_ID_MAX_LENGTH


def fetch_learner_state(subject_id: str) -> LearnerState | None:
    """Fetch a pre-aggregated learner mastery state from Supabase.

    Returns None when no matching student exists.
    Raises RuntimeError if Supabase is unconfigured or the query fails.
    """
    client = get_supabase_client()
    if client is None:
        raise RuntimeError("Supabase client is not configured.")

    try:
        response = (
            client.table("learner_states")
            .select("subject_id, mastery_score, total_questions, correct_answers, last_question_id")
            .eq("subject_id", subject_id)
            .maybe_single()
            .execute()
        )
    except Exception as e:
        print(f"WARNING: Failed to fetch learner state from Supabase: {e}")
        raise RuntimeError("Database query failed.") from e

    row = response.data if response else None
    if not row:
        return None

    mastery_score = max(0.0, min(1.0, float(row["mastery_score"])))
    total_questions = int(row.get("total_questions") or 0)
    raw_correct = row.get("correct_answers")
    correct_answers = int(raw_correct) if raw_correct is not None else None
    uncertainty = compute_sample_aware_uncertainty(
        mastery_score=mastery_score,
        total_questions=total_questions,
        correct_answers=correct_answers,
    )
    concept_id = str(row.get("last_question_id") or "unknown").strip() or "unknown"
    return LearnerState(
        mastery=mastery_score,
        uncertainty=uncertainty,
        concept_id=concept_id,
    )


def get_random_subject_id() -> str:
    """Return a random subject_id from Supabase via SQL RPC."""
    client = get_supabase_client()
    if client is not None:
        try:
            response = client.rpc("get_random_learner_id").execute()
            if response and response.data:
                return str(response.data)
        except Exception as e:
            print(f"WARNING: Failed to fetch random learner from Supabase: {e}")

    return "u63386"  # Fallback


def get_analytics_summary() -> dict | None:
    """Return global dataset statistics computed in Postgres via SQL RPC."""
    client = get_supabase_client()
    if client is None:
        return None

    try:
        response = client.rpc("get_analytics_summary").execute()
        rows = response.data if response else None
        if not rows:
            return None
        row = rows[0] if isinstance(rows, list) else rows
        if not row or int(row.get("total_students", 0)) == 0:
            return None
        return row
    except Exception as e:
        print(f"WARNING: Failed to fetch analytics summary from Supabase: {e}")
        return None


def fetch_session_logs(session_token_hash: str, limit: int = 200) -> list[dict]:
    """Return the most recent logs strictly scoped to a session token hash (newest first)."""
    if not session_token_hash:
        return []

    client = get_supabase_client()
    if client is None:
        return []

    try:
        response = (
            client.table("session_logs")
            .select("time, tag, type, text, session_id")
            .eq("session_token_hash", session_token_hash)
            .order("created_at", desc=True)
            .order("id", desc=True)
            .limit(limit)
            .execute()
        )
        return response.data if response and response.data else []
    except Exception as e:
        print(f"WARNING: Failed to fetch session logs from Supabase: {e}")
        return []


def insert_session_logs(entries: list[dict]) -> None:
    """Persist one or more session log entries to Supabase."""
    if not entries:
        return

    client = get_supabase_client()
    if client is None:
        return

    try:
        client.table("session_logs").insert(entries).execute()
    except Exception as e:
        print(f"WARNING: Failed to insert session logs into Supabase: {e}")


def insert_model_evaluation(row: dict) -> None:
    """Persist a single privacy-safe model evaluation row to Supabase."""
    global _model_eval_rpc_disabled_until
    if not row:
        return
    if time.monotonic() < _model_eval_rpc_disabled_until:
        return

    client = get_supabase_client()
    if client is None:
        return

    try:
        client.table("model_evaluations").insert(row).execute()
    except Exception as e:
        print(f"WARNING: Failed to insert model evaluation into Supabase: {e}")
        _model_eval_rpc_disabled_until = time.monotonic() + _MODEL_EVAL_MISSING_TTL_SECONDS


def insert_model_evaluations_batch(rows: list[dict]) -> int:
    """Insert a batch of benchmark evaluation rows into Supabase. Returns count inserted."""
    if not rows:
        return 0
    client = get_supabase_client()
    if client is None:
        raise RuntimeError("Supabase client is not configured.")

    inserted = 0
    chunk_size = 200
    for start in range(0, len(rows), chunk_size):
        chunk = rows[start : start + chunk_size]
        client.table("model_evaluations").insert(chunk).execute()
        inserted += len(chunk)
    return inserted


def get_model_accuracy_summary(source: str | None = None) -> list[dict]:
    """Return global historical per-model accuracy aggregates via Postgres RPC."""
    global _model_eval_rpc_disabled_until
    if time.monotonic() < _model_eval_rpc_disabled_until:
        return []

    client = get_supabase_client()
    if client is None:
        return []

    normalized_source = source if source in ("benchmark", "live") else None
    try:
        response = client.rpc(
            "get_model_accuracy_summary",
            {"p_source": normalized_source},
        ).execute()
        rows = response.data if response else None
        if not rows or not isinstance(rows, list):
            return []
        return rows
    except Exception as e:
        print(f"WARNING: Failed to fetch model accuracy summary from Supabase: {e}")
        _model_eval_rpc_disabled_until = time.monotonic() + _MODEL_EVAL_MISSING_TTL_SECONDS
        return []


def fetch_stratified_learners(per_cohort: int = 5, seed: int = 42) -> list[dict]:
    """Fetch a reproducible stratified sample across all 4 pedagogical rule tiers.

    Uses sample-size-aware Beta posterior uncertainty (`compute_sample_aware_uncertainty`)
    so sparse-evidence learners properly land in the `assess` tier (uncertainty > 0.70):
      - assess:    uncertainty > 0.70 (sparse evidence, regardless of raw mastery)
      - learn:     uncertainty <= 0.70 and mastery < 0.40
      - practice:  uncertainty <= 0.70 and 0.40 <= mastery < 0.80
      - challenge: uncertainty <= 0.70 and mastery >= 0.80
    """
    import random

    client = get_supabase_client()
    if client is None:
        raise RuntimeError("Supabase client is not configured.")

    rng = random.Random(seed)
    response = (
        client.table("learner_states")
        .select("subject_id, mastery_score, last_question_id, total_questions, correct_answers")
        .order("subject_id")
        .limit(max(per_cohort * 250, 1000))
        .execute()
    )
    rows = response.data if response and response.data else []

    buckets: dict[str, list[dict]] = {
        "assess": [],
        "learn": [],
        "practice": [],
        "challenge": [],
    }
    for row in rows:
        mastery_score = max(0.0, min(1.0, float(row["mastery_score"])))
        total_questions = int(row.get("total_questions") or 0)
        raw_correct = row.get("correct_answers")
        correct_answers = int(raw_correct) if raw_correct is not None else None
        uncertainty = compute_sample_aware_uncertainty(
            mastery_score=mastery_score,
            total_questions=total_questions,
            correct_answers=correct_answers,
        )
        concept_id = str(row.get("last_question_id") or "unknown").strip() or "unknown"

        if uncertainty > 0.70:
            label = "assess"
        elif mastery_score < 0.40:
            label = "learn"
        elif mastery_score < 0.80:
            label = "practice"
        else:
            label = "challenge"

        buckets[label].append(
            {
                "cohort": label,
                "subject_id": str(row["subject_id"]),
                "total_questions": total_questions,
                "mastery": mastery_score,
                "uncertainty": uncertainty,
                "concept_id": concept_id,
            }
        )

    # Also top up any sparse bucket directly with targeted queries if the 1,000-row scan missed it
    if len(buckets["assess"]) < per_cohort:
        sparse_resp = (
            client.table("learner_states")
            .select("subject_id, mastery_score, last_question_id, total_questions, correct_answers")
            .lte("total_questions", 1)
            .limit(max(per_cohort * 20, 200))
            .execute()
        )
        seen_ids = {item["subject_id"] for item in buckets["assess"]}
        for row in (sparse_resp.data if sparse_resp and sparse_resp.data else []):
            sid = str(row["subject_id"])
            if sid in seen_ids:
                continue
            mastery_score = max(0.0, min(1.0, float(row["mastery_score"])))
            total_questions = int(row.get("total_questions") or 0)
            raw_correct = row.get("correct_answers")
            correct_answers = int(raw_correct) if raw_correct is not None else None
            uncertainty = compute_sample_aware_uncertainty(
                mastery_score=mastery_score,
                total_questions=total_questions,
                correct_answers=correct_answers,
            )
            if uncertainty > 0.70:
                buckets["assess"].append(
                    {
                        "cohort": "assess",
                        "subject_id": sid,
                        "total_questions": total_questions,
                        "mastery": mastery_score,
                        "uncertainty": uncertainty,
                        "concept_id": str(row.get("last_question_id") or "unknown").strip() or "unknown",
                    }
                )
                seen_ids.add(sid)

    sample: list[dict] = []
    for label in ("assess", "learn", "practice", "challenge"):
        pool = buckets[label]
        if not pool:
            continue
        picked = pool if len(pool) <= per_cohort else rng.sample(pool, per_cohort)
        sample.extend(picked)
    return sample
