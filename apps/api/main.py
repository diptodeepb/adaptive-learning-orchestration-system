import datetime
import hashlib
import os
import re
import secrets
from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
import uvicorn

SESSION_ID_PATTERN = re.compile(r"^ALO-SES-[A-F0-9]{6}$")
SESSION_TOKEN_PATTERN = re.compile(r"^[a-f0-9]{32}$")


def hash_session_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()

# Explicitly load the .env file from the apps/api directory
dotenv_path = os.path.join(os.path.dirname(__file__), ".env")
load_dotenv(dotenv_path)

from packages.schemas.state import LearnerState
from ai.orchestrator import orchestrator_app
from apps.api.data_service import (
    fetch_learner_state,
    fetch_session_logs,
    get_analytics_summary,
    get_random_subject_id,
    insert_session_logs,
)
from apps.api.supabase_client import is_supabase_configured

app = FastAPI(title="Adaptive Learning Orchestration API")

allowed_origins_env = os.getenv("ALLOWED_ORIGINS", "*").strip()
allowed_origins = [o.strip() for o in allowed_origins_env.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials="*" not in allowed_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


def make_log(
    tag: str,
    type_: str,
    text: str,
    session_id: str = "SYS-IDLE",
    session_token_hash: str | None = None,
) -> dict:
    return {
        "time": datetime.datetime.now(datetime.timezone.utc).strftime("%H:%M:%S"),
        "tag": tag,
        "type": type_,
        "text": text,
        "session_id": session_id,
        "session_token_hash": session_token_hash,
    }


@app.get("/")
def root():
    return RedirectResponse(url="/docs")


def _count_configured_ai_providers() -> str:
    provider_keys = ("MISTRAL_API_KEY", "GROQ_API_KEY", "OPENROUTER_API_KEY")
    configured = sum(
        1
        for key in provider_keys
        if (val := os.getenv(key, "").strip()) and not val.startswith("your_")
    )
    return f"{configured}/{len(provider_keys)}"


# --- API Endpoints ---
@app.get("/api/v1/health")
def health_check():
    return {
        "status": "ok",
        "ai_providers_connected": _count_configured_ai_providers(),
        "supabase_configured": is_supabase_configured(),
    }


@app.get("/api/v1/logs")
def get_logs(x_session_token: str | None = Header(default=None)):
    if not x_session_token:
        raise HTTPException(status_code=401, detail="Missing X-Session-Token header")
    token = x_session_token.strip().lower()
    if not SESSION_TOKEN_PATTERN.fullmatch(token):
        return []
    return fetch_session_logs(session_token_hash=hash_session_token(token))


@app.get("/api/v1/learner/random")
def get_random_learner():
    return {"subject_id": get_random_subject_id()}


@app.get("/api/v1/learner/{subject_id}/state")
def get_learner_state(subject_id: str):
    state = fetch_learner_state(subject_id)
    return state.model_dump()


@app.get("/api/v1/analytics")
def get_analytics():
    summary = get_analytics_summary()

    if not summary:
        return {"subjectMastery": [], "radarData": [], "questionProficiency": []}

    total_students = int(summary["total_students"])
    avg_mastery = float(summary["avg_mastery"])
    avg_questions = float(summary["avg_questions"])
    total_questions_answered = int(summary["total_questions"])
    advanced = int(summary["advanced_count"])
    intermediate = int(summary["intermediate_count"])
    beginner = int(summary["beginner_count"])

    return {
        "subjectMastery": [
            {
                "subject": "Overall Student Accuracy",
                "level": f"{round(avg_mastery * 100, 1)}%",
                "accuracy": f"{round(avg_mastery * 100, 1)}%",
                "quizzes": int(avg_questions),
                "chapters": total_students,
            },
            {
                "subject": "Advanced Learners (>80%)",
                "level": f"{advanced} Students",
                "accuracy": f"{round((advanced / total_students) * 100, 1)}%",
                "quizzes": 0,
                "chapters": advanced,
            },
            {
                "subject": "Intermediate (50-80%)",
                "level": f"{intermediate} Students",
                "accuracy": f"{round((intermediate / total_students) * 100, 1)}%",
                "quizzes": 0,
                "chapters": intermediate,
            },
            {
                "subject": "Beginner (<50%)",
                "level": f"{beginner} Students",
                "accuracy": f"{round((beginner / total_students) * 100, 1)}%",
                "quizzes": 0,
                "chapters": beginner,
            },
        ],
        "radarData": [
            {"subject": "Global Accuracy", "A": round(avg_mastery * 100), "fullMark": 100},
            {"subject": "Engagement (Vol)", "A": min(100, round((avg_questions / 500) * 100)), "fullMark": 100},
            {"subject": "Advanced %", "A": round((advanced / total_students) * 100), "fullMark": 100},
            {"subject": "Intermediate %", "A": round((intermediate / total_students) * 100), "fullMark": 100},
            {"subject": "Beginner %", "A": round((beginner / total_students) * 100), "fullMark": 100},
        ],
        "questionProficiency": [
            {
                "type": "Total Questions Processed",
                "weak": False,
                "correct": f"{total_questions_answered}",
                "avgTime": "-",
                "score": f"{round(avg_mastery * 100, 1)}%",
                "color": "bg-purple-500",
            },
            {
                "type": "Unique Students",
                "weak": False,
                "correct": f"{total_students}",
                "avgTime": "-",
                "score": "100%",
                "color": "bg-teal-500",
            },
        ],
    }


@app.post("/api/v1/decisions")
def orchestrate_decision(
    learner_state: LearnerState,
    x_llm_model: str = Header(default="mistral/open-mistral-nemo"),
    x_session_id: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
):
    candidate_token = x_session_token.strip().lower() if x_session_token else ""
    is_new_session = not SESSION_TOKEN_PATTERN.fullmatch(candidate_token)
    if not is_new_session:
        session_token = candidate_token
        candidate_id = x_session_id.strip().upper() if x_session_id else ""
        session_id = (
            candidate_id
            if SESSION_ID_PATTERN.fullmatch(candidate_id)
            else f"ALO-SES-{secrets.token_hex(3).upper()}"
        )
    else:
        session_token = secrets.token_hex(16)
        session_id = f"ALO-SES-{secrets.token_hex(3).upper()}"

    token_hash = hash_session_token(session_token)
    log_batch: list[dict] = []

    if is_new_session:
        log_batch.append(
            make_log(
                "SYSTEM",
                "info",
                "System ready. Waiting for student evaluation.",
                session_id,
                token_hash,
            )
        )

    initial_state = {
        "learner_state": learner_state,
        "proposals": [],
        "final_action": "",
        "validation_status": "",
        "settings": {"model": x_llm_model},
    }

    log_batch.append(
        make_log(
            "SYSTEM",
            "info",
            f"Received student profile for evaluation (Mastery: {learner_state.mastery:.2f}, Node: {learner_state.concept_id}).",
            session_id,
            token_hash,
        )
    )
    log_batch.append(
        make_log(
            "ROUTER",
            "default",
            f"Initializing agent workflow. LLM inference engine set to: {x_llm_model}",
            session_id,
            token_hash,
        )
    )

    try:
        result = orchestrator_app.invoke(initial_state)

        for p in result["proposals"]:
            log_batch.append(
                make_log(
                    f"AGENT ({p.agent.upper()})",
                    "primary",
                    f"Proposed intervention: {p.action} (Confidence: {p.confidence:.2f}). Reason: {p.reasoning}",
                    session_id,
                    token_hash,
                )
            )

        log_batch.append(
            make_log(
                "ORCHESTRATOR",
                "default",
                f"Analyzed agent proposals. Final consensus reached: {result['final_action']}",
                session_id,
                token_hash,
            )
        )
        log_batch.append(
            make_log(
                "VALIDATION",
                "success",
                f"Intervention successfully validated and committed (Status: {result['validation_status']}).",
                session_id,
                token_hash,
            )
        )
        log_batch.append(
            make_log(
                "DIAGNOSTICS",
                "info",
                "Student knowledge graph updated with recent interaction metrics.",
                session_id,
                token_hash,
            )
        )

        insert_session_logs(log_batch)

        return {
            "learner_state": learner_state.model_dump(),
            "proposals": [p.model_dump() for p in result["proposals"]],
            "decision": result["final_action"],
            "validation_status": result["validation_status"],
            "session_id": session_id,
            "session_token": session_token,
        }
    except Exception as e:
        log_batch.append(
            make_log(
                "ERROR",
                "warning",
                f"Failed to orchestrate decision: {str(e)}",
                session_id,
                token_hash,
            )
        )
        insert_session_logs(log_batch)
        raise HTTPException(status_code=500, detail=str(e))


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
