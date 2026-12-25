from packages.schemas.state import LearnerState
from apps.api.supabase_client import get_supabase_client


def fetch_learner_state(subject_id: str) -> LearnerState:
    """Fetch a pre-aggregated learner mastery state from Supabase."""
    client = get_supabase_client()
    if client is not None:
        try:
            response = (
                client.table("learner_states")
                .select("subject_id, mastery_score, last_question_id")
                .eq("subject_id", subject_id)
                .maybe_single()
                .execute()
            )
            row = response.data if response else None
            if row:
                mastery_score = float(row["mastery_score"])
                return LearnerState(
                    mastery=mastery_score,
                    uncertainty=round(1.0 - mastery_score, 2),
                    concept_id=str(row.get("last_question_id") or "unknown"),
                )
        except Exception as e:
            print(f"WARNING: Failed to fetch learner state from Supabase: {e}")

    # Default state if student not found or Supabase is not initialized
    return LearnerState(
        mastery=0.1,
        uncertainty=0.9,
        concept_id="unknown",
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
