import collections
import datetime
import hashlib
import math
import os
import re
import secrets
import threading
import time
from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException, Path, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
import uvicorn

SESSION_ID_PATTERN = re.compile(r"^ALO-SES-[A-F0-9]{6}$")
SESSION_TOKEN_PATTERN = re.compile(r"^[a-f0-9]{32}$")
SUBJECT_ID_CHARS_PATTERN = re.compile(r"^[a-z0-9]+$")
ALLOWED_LLM_MODELS = frozenset(
    {
        "groq/qwen/qwen3.8-27b",
        "groq/openai/gpt-oss-20b",
        "groq/openai/gpt-oss-120b",
        "mistral/ministral-14b-latest",
    }
)


def hash_session_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()

# Explicitly load the .env file from the apps/api directory
dotenv_path = os.path.join(os.path.dirname(__file__), ".env")
load_dotenv(dotenv_path)

from packages.schemas.state import LearnerState
from ai.metrics import build_model_evaluation_row
from ai.orchestrator import orchestrator_app
from apps.api.data_service import (
    SUBJECT_ID_HARD_CAP,
    SUBJECT_ID_MIN_LENGTH,
    fetch_learner_state,
    fetch_session_logs,
    get_analytics_summary,
    get_model_accuracy_summary,
    get_random_subject_id,
    get_subject_id_max_length,
    insert_model_evaluation,
    insert_session_logs,
)
from apps.api.supabase_client import is_supabase_configured

_MAX_REQUEST_BODY_BYTES = 16 * 1024  # 16 KB cap for JSON API payloads
_ENABLE_API_DOCS = (
    os.getenv("ENABLE_API_DOCS", "").strip().lower() in ("1", "true", "yes")
    or os.getenv("VERCEL_ENV", "").strip().lower() != "production"
)
_RATE_LIMIT_RULES: list[tuple[str, str, int, float]] = [
    ("POST", "/api/v1/decisions", 15, 60.0),
    ("GET", "/api/v1/logs", 60, 60.0),
    ("GET", "/api/v1/analytics", 120, 60.0),
    ("GET", "/api/v1/learner", 120, 60.0),
]
_rate_buckets: dict[tuple[str, str], collections.deque[float]] = {}
_rate_lock = threading.Lock()
_RATE_BUCKETS_MAX_KEYS = 5000

app = FastAPI(
    title="Adaptive Learning Orchestration API",
    docs_url="/docs" if _ENABLE_API_DOCS else None,
    redoc_url="/redoc" if _ENABLE_API_DOCS else None,
    openapi_url="/openapi.json" if _ENABLE_API_DOCS else None,
)

allowed_origins_env = os.getenv("ALLOWED_ORIGINS", "").strip()
allowed_origins = [o.strip() for o in allowed_origins_env.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=bool(allowed_origins) and "*" not in allowed_origins,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=[
        "Content-Type",
        "X-Subject-Id",
        "X-LLM-Model",
        "X-Confidence-Threshold",
        "X-Verbose-Logging",
        "X-Max-Log-Entries",
        "X-Session-Id",
        "X-Session-Token",
    ],
)


def _get_client_ip(request: Request) -> str:
    # Prefer platform-set header on Vercel; fall back to first forwarded IP or socket host
    real_ip = request.headers.get("x-real-ip", "").strip()
    if real_ip:
        return real_ip[:64]
    forwarded = request.headers.get("x-forwarded-for", "").strip()
    if forwarded:
        return forwarded.split(",")[0].strip()[:64]
    return (request.client.host if request.client else "unknown")[:64]


def _check_rate_limit(request: Request) -> int | None:
    """Return Retry-After seconds if rate-limited, else None (sliding window, per-instance)."""
    method = request.method.upper()
    path = request.url.path
    matched_rule = None
    for rule_method, prefix, max_hits, window_sec in _RATE_LIMIT_RULES:
        if method == rule_method and path.startswith(prefix):
            matched_rule = (prefix, max_hits, window_sec)
            break
    if matched_rule is None:
        return None

    prefix, max_hits, window_sec = matched_rule
    client_ip = _get_client_ip(request)
    key = (client_ip, f"{method}:{prefix}")
    now = time.monotonic()
    cutoff = now - window_sec

    with _rate_lock:
        if len(_rate_buckets) >= _RATE_BUCKETS_MAX_KEYS and key not in _rate_buckets:
            # Drop stale buckets to bound memory usage
            stale_keys = [
                k for k, dq in _rate_buckets.items() if not dq or dq[-1] < cutoff
            ]
            for stale in stale_keys[:1000]:
                _rate_buckets.pop(stale, None)
            if len(_rate_buckets) >= _RATE_BUCKETS_MAX_KEYS:
                _rate_buckets.pop(next(iter(_rate_buckets)), None)

        bucket = _rate_buckets.setdefault(key, collections.deque())
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        if len(bucket) >= max_hits:
            retry_after = max(1, int(window_sec - (now - bucket[0])) + 1)
            return retry_after
        bucket.append(now)
    return None


def _apply_security_headers(response, path: str) -> None:
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
    response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
    if path.startswith(("/api/v1/logs", "/api/v1/decisions", "/api/v1/learner/")):
        response.headers["Cache-Control"] = "no-store"


@app.middleware("http")
async def security_and_rate_limit_middleware(request: Request, call_next):
    path = request.url.path

    # OWASP API4:2023 - Reject oversized request payloads early
    content_length = request.headers.get("content-length")
    if content_length and request.method.upper() in ("POST", "PUT", "PATCH"):
        try:
            if int(content_length) > _MAX_REQUEST_BODY_BYTES:
                resp = JSONResponse(
                    status_code=413,
                    content={"detail": "Request payload too large."},
                )
                _apply_security_headers(resp, path)
                return resp
        except ValueError:
            resp = JSONResponse(
                status_code=400,
                content={"detail": "Invalid Content-Length header."},
            )
            _apply_security_headers(resp, path)
            return resp

    # OWASP API4:2023 - Sliding-window rate limiting per IP & endpoint group
    retry_after = _check_rate_limit(request)
    if retry_after is not None:
        resp = JSONResponse(
            status_code=429,
            content={"detail": "Too many requests. Please try again shortly."},
            headers={"Retry-After": str(retry_after)},
        )
        _apply_security_headers(resp, path)
        return resp

    response = await call_next(request)
    _apply_security_headers(response, path)
    return response


def validate_subject_id(raw_id: str | None) -> str:
    """Strictly validate Student ID against lowercase alphanumeric allowlist and DB max length."""
    max_len = get_subject_id_max_length()
    if not raw_id or not isinstance(raw_id, str):
        raise HTTPException(
            status_code=400,
            detail=f"Student ID is required ({SUBJECT_ID_MIN_LENGTH}–{max_len} lowercase alphanumeric characters).",
        )
    if (
        len(raw_id) < SUBJECT_ID_MIN_LENGTH
        or len(raw_id) > max_len
        or not SUBJECT_ID_CHARS_PATTERN.fullmatch(raw_id)
    ):
        raise HTTPException(
            status_code=400,
            detail=(
                f"Invalid Student ID format. Must be {SUBJECT_ID_MIN_LENGTH}–{max_len} "
                "lowercase alphanumeric characters (a-z, 0-9)."
            ),
        )
    return raw_id


def resolve_verified_learner_state(subject_id: str) -> LearnerState:
    """Validate subject_id and return its authoritative Supabase record, or raise 400/404/503."""
    clean_id = validate_subject_id(subject_id)
    try:
        state = fetch_learner_state(clean_id)
    except RuntimeError:
        raise HTTPException(
            status_code=503,
            detail="Unable to verify Student ID right now because the database is unavailable.",
        )
    if state is None:
        raise HTTPException(
            status_code=404,
            detail=f"Student ID '{clean_id}' was not found in the dataset.",
        )
    return state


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
    if _ENABLE_API_DOCS:
        return RedirectResponse(url="/docs")
    return {"service": "ALOS API", "status": "ok"}


def _get_configured_ai_providers() -> dict[str, bool]:
    provider_keys = {
        "groq": "GROQ_API_KEY",
        "mistral": "MISTRAL_API_KEY",
    }
    return {
        provider: bool((val := os.getenv(env_name, "").strip()) and not val.startswith("your_"))
        for provider, env_name in provider_keys.items()
    }


def _count_configured_ai_providers(providers: dict[str, bool]) -> str:
    configured = sum(1 for is_configured in providers.values() if is_configured)
    return f"{configured}/{len(providers)}"


# --- API Endpoints ---
@app.get("/api/v1/health")
def health_check():
    """Minimal liveness & required-dependency status without exposing internal topology or models."""
    providers = _get_configured_ai_providers()
    return {
        "status": "ok",
        "ai_providers_connected": _count_configured_ai_providers(providers),
        "ai_providers": providers,
        "supabase_configured": is_supabase_configured(),
    }


def parse_confidence_threshold(raw_value: str | None) -> float:
    if raw_value is None or not raw_value.strip():
        return 0.7
    try:
        parsed = float(raw_value.strip())
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid X-Confidence-Threshold header. Must be a number between 0.0 and 1.0.",
        )
    if not math.isfinite(parsed) or parsed < 0.0 or parsed > 1.0:
        raise HTTPException(
            status_code=400,
            detail="X-Confidence-Threshold must be a finite number between 0.0 and 1.0.",
        )
    return round(parsed, 2)


def parse_verbose_logging(raw_value: str | None) -> bool:
    if raw_value is None or not raw_value.strip():
        return True
    normalized = raw_value.strip().lower()
    if normalized in ("true", "1"):
        return True
    if normalized in ("false", "0"):
        return False
    raise HTTPException(
        status_code=400,
        detail="Invalid X-Verbose-Logging header. Must be 'true' or 'false'.",
    )


def parse_max_log_entries(raw_value: str | None) -> int:
    if raw_value is None or not raw_value.strip():
        return 100
    try:
        parsed = int(raw_value.strip())
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid X-Max-Log-Entries header. Must be an integer between 1 and 1000.",
        )
    if parsed < 1 or parsed > 1000:
        raise HTTPException(
            status_code=400,
            detail="X-Max-Log-Entries must be between 1 and 1000.",
        )
    return parsed


@app.get("/api/v1/logs")
def get_logs(
    x_session_token: str | None = Header(default=None),
    limit: int = Query(default=100, ge=1, le=1000),
):
    if not x_session_token:
        raise HTTPException(status_code=401, detail="Missing X-Session-Token header")
    token = x_session_token.strip().lower()
    if len(token) > 64 or not SESSION_TOKEN_PATTERN.fullmatch(token):
        raise HTTPException(status_code=401, detail="Invalid X-Session-Token header")
    return fetch_session_logs(session_token_hash=hash_session_token(token), limit=limit)


@app.get("/api/v1/learner/constraints")
def get_learner_constraints():
    max_len = get_subject_id_max_length()
    return {
        "min_length": SUBJECT_ID_MIN_LENGTH,
        "max_length": max_len,
        "pattern": f"^[a-z0-9]{{{SUBJECT_ID_MIN_LENGTH},{max_len}}}$",
    }


@app.get("/api/v1/learner/random")
def get_random_learner():
    return {"subject_id": get_random_subject_id()}


@app.get("/api/v1/learner/{subject_id}/state")
def get_learner_state(
    subject_id: str = Path(..., min_length=1, max_length=SUBJECT_ID_HARD_CAP),
):
    state = resolve_verified_learner_state(subject_id)
    return state.model_dump()


def _safe_ratio(numerator: int, denominator: int) -> float | None:
    if denominator <= 0:
        return None
    return round(numerator / denominator, 4)


def _format_model_accuracy_payload(source: str | None) -> tuple[list[dict], dict]:
    normalized = source if source in ("benchmark", "live") else "all"
    rows = get_model_accuracy_summary(None if normalized == "all" else normalized)
    if not rows:
        return [], {
            "source": "none",
            "requestedSource": normalized,
            "totalRuns": 0,
            "heuristicFallbackRuns": 0,
        }

    formatted: list[dict] = []
    total_runs = 0
    total_heuristic = 0
    for row in rows:
        runs = int(row.get("total_runs") or 0)
        rule_checked = int(row.get("rule_checked") or 0)
        rule_correct = int(row.get("rule_correct") or 0)
        primary_hits = int(row.get("primary_hits") or 0)
        validation_passed = int(row.get("validation_passed_count") or 0)
        agreement_checked = int(row.get("agreement_checked") or 0)
        agreements = int(row.get("agreements") or 0)
        fallback_runs = int(row.get("fallback_runs") or 0)
        heuristic_runs = int(row.get("heuristic_runs") or 0)
        avg_conf_raw = row.get("avg_confidence")
        avg_latency_raw = row.get("avg_latency_ms")

        total_runs += runs
        total_heuristic += heuristic_runs

        formatted.append(
            {
                "modelId": str(row.get("requested_model") or "unknown"),
                "runs": runs,
                "ruleAccuracy": _safe_ratio(rule_correct, rule_checked),
                "primarySuccess": _safe_ratio(primary_hits, runs),
                "validationPass": _safe_ratio(validation_passed, runs),
                "avgConfidence": round(float(avg_conf_raw), 4) if avg_conf_raw is not None else None,
                "agreement": _safe_ratio(agreements, agreement_checked),
                "fallbackRate": _safe_ratio(fallback_runs, runs),
                "heuristicFallbackRuns": heuristic_runs,
                "avgLatencyMs": round(float(avg_latency_raw), 1) if avg_latency_raw is not None else None,
            }
        )

    return formatted, {
        "source": normalized,
        "requestedSource": normalized,
        "totalRuns": total_runs,
        "heuristicFallbackRuns": total_heuristic,
    }


def _build_dataset_analytics_payload() -> dict:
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


@app.get("/api/v1/analytics/models")
def get_model_analytics(
    source: str = Query(default="all", pattern="^(all|benchmark|live)$"),
):
    model_accuracy, model_meta = _format_model_accuracy_payload(source)
    return {
        "modelAccuracy": model_accuracy,
        "modelAccuracyMeta": model_meta,
    }


@app.get("/api/v1/analytics/dataset")
def get_dataset_analytics():
    return _build_dataset_analytics_payload()


@app.get("/api/v1/analytics")
def get_analytics(
    source: str = Query(default="all", pattern="^(all|benchmark|live)$"),
):
    dataset_payload = _build_dataset_analytics_payload()
    model_accuracy, model_meta = _format_model_accuracy_payload(source)
    return {
        **dataset_payload,
        "modelAccuracy": model_accuracy,
        "modelAccuracyMeta": model_meta,
    }


@app.post("/api/v1/decisions")
def orchestrate_decision(
    learner_state: LearnerState | None = None,
    x_subject_id: str | None = Header(default=None),
    x_llm_model: str = Header(default="groq/qwen/qwen3.8-27b"),
    x_confidence_threshold: str | None = Header(default=None),
    x_verbose_logging: str | None = Header(default=None),
    x_max_log_entries: str | None = Header(default=None),
    x_session_id: str | None = Header(default=None),
    x_session_token: str | None = Header(default=None),
):
    # Strictly validate all settings headers against server allowlists / bounds
    model_name = x_llm_model.strip()
    if len(model_name) > 128 or model_name not in ALLOWED_LLM_MODELS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported LLM model selection.",
        )

    confidence_threshold = parse_confidence_threshold(x_confidence_threshold)
    verbose_logging = parse_verbose_logging(x_verbose_logging)
    max_context_logs = parse_max_log_entries(x_max_log_entries)

    settings_applied = {
        "model": model_name,
        "confidence_threshold": confidence_threshold,
        "verbose_logging": verbose_logging,
        "max_context_logs": max_context_logs,
    }

    # Always verify Student ID against Supabase and use the authoritative DB record
    # so invalid/spoofed IDs cannot generate false records or false session logs.
    verified_subject_id = validate_subject_id(x_subject_id)
    verified_state = resolve_verified_learner_state(verified_subject_id)
    _ = learner_state  # Never trust client-supplied mastery/uncertainty/concept_id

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
        "learner_state": verified_state,
        "proposals": [],
        "final_action": "",
        "validation_status": "",
        "settings": {
            "model": model_name,
            "confidence_threshold": confidence_threshold,
            "models_used": {},
            "models_attempted": {},
        },
        "filtered_agents": [],
        "models_used": {},
        "models_attempted": {},
    }

    verbose_note = (
        "verbose=ON" if verbose_logging else "verbose=OFF (per-agent events omitted)"
    )
    log_batch.append(
        make_log(
            "SYSTEM",
            "info",
            (
                f"Evaluating verified student {verified_subject_id} "
                f"(Mastery: {verified_state.mastery:.2f}, Uncertainty: {verified_state.uncertainty:.2f}, "
                f"Node: {verified_state.concept_id}) | "
                f"Config: model={model_name}, threshold={confidence_threshold:.2f}, "
                f"log_cap={max_context_logs}, {verbose_note}."
            ),
            session_id,
            token_hash,
        )
    )
    if verbose_logging:
        log_batch.append(
            make_log(
                "ROUTER",
                "default",
                (
                    f"Initializing agent workflow. Primary LLM: {model_name} | "
                    f"Confidence threshold: {confidence_threshold:.2f} | "
                    f"Log display cap: {max_context_logs}."
                ),
                session_id,
                token_hash,
            )
        )

    try:
        started_at = time.perf_counter()
        result = orchestrator_app.invoke(initial_state)
        latency_ms = (time.perf_counter() - started_at) * 1000.0
        filtered_agents: list[str] = list(result.get("filtered_agents", []))
        models_used: dict[str, str] = dict(result.get("models_used", {}))
        models_attempted: dict[str, list[str]] = {
            k: list(v) for k, v in result.get("models_attempted", {}).items()
        }

        if verbose_logging:
            for p in result["proposals"]:
                gate = (
                    f"FILTERED < {confidence_threshold:.2f}"
                    if p.agent in filtered_agents
                    else f"QUALIFIED >= {confidence_threshold:.2f}"
                )
                log_batch.append(
                    make_log(
                        f"AGENT ({p.agent.upper()})",
                        "primary",
                        f"Proposed intervention: {p.action} (Confidence: {p.confidence:.2f}, {gate}). Reason: {p.reasoning}",
                        session_id,
                        token_hash,
                    )
                )

        filter_summary = (
            f" Filtered below {confidence_threshold:.2f}: {', '.join(filtered_agents)}."
            if filtered_agents
            else ""
        )
        models_summary = (
            f" Models used: {', '.join(f'{k}={v}' for k, v in models_used.items())}."
            if models_used
            else ""
        )
        fallback_notes = [
            f"{step}: {' -> '.join(chain)}"
            for step, chain in models_attempted.items()
            if len(chain) > 1 or (models_used.get(step) and models_used.get(step) != model_name)
        ]
        fallback_summary = (
            f" Fallback path ({'; '.join(fallback_notes)})."
            if fallback_notes
            else ""
        )
        log_batch.append(
            make_log(
                "ORCHESTRATOR",
                "default",
                f"Final consensus reached: {result['final_action']}.{filter_summary}{models_summary}{fallback_summary}",
                session_id,
                token_hash,
            )
        )
        log_batch.append(
            make_log(
                "VALIDATION",
                "success" if not filtered_agents and result["validation_status"] != "BELOW_CONFIDENCE_THRESHOLD" else "info",
                f"Intervention validated and committed (Status: {result['validation_status']}, Threshold: {confidence_threshold:.2f}).",
                session_id,
                token_hash,
            )
        )
        if verbose_logging:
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
        insert_model_evaluation(
            build_model_evaluation_row(
                source="live",
                requested_model=model_name,
                learner_state=verified_state,
                confidence_threshold=confidence_threshold,
                proposals=result["proposals"],
                final_action=result["final_action"],
                validation_status=result["validation_status"],
                models_used=models_used,
                models_attempted=models_attempted,
                latency_ms=latency_ms,
            )
        )

        return {
            "subject_id": verified_subject_id,
            "learner_state": verified_state.model_dump(),
            "proposals": [p.model_dump() for p in result["proposals"]],
            "decision": result["final_action"],
            "validation_status": result["validation_status"],
            "filtered_agents": filtered_agents,
            "models_used": models_used,
            "models_attempted": models_attempted,
            "settings_applied": settings_applied,
            "session_id": session_id,
            "session_token": session_token,
        }
    except Exception as e:
        print(f"ERROR: Orchestrator failed ({type(e).__name__}) for {verified_subject_id}")
        log_batch.append(
            make_log(
                "ERROR",
                "warning",
                "Failed to orchestrate decision due to an internal pipeline error.",
                session_id,
                token_hash,
            )
        )
        insert_session_logs(log_batch)
        raise HTTPException(
            status_code=500,
            detail="Orchestrator pipeline encountered an internal error.",
        )


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
