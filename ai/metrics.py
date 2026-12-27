import math
from packages.schemas.state import InterventionProposal, LearnerState

# Maximum standard deviation of a Beta(alpha=1, beta=1) uniform prior (n = 0)
_MAX_BETA_STD = math.sqrt(1.0 / 12.0)


def compute_sample_aware_uncertainty(
    mastery_score: float,
    total_questions: int = 0,
    correct_answers: int | None = None,
) -> float:
    """Normalized Beta(1, 1) posterior standard deviation in [0.0, 1.0].

    Unlike the naive `1 - mastery` proxy, this reflects evidence volume:
      - n=0 (no observations)       -> 1.00
      - n=1, k=1 (1/1, 100% acc)    -> 0.82 (triggers ASSESS instead of false certainty)
      - n=10, k=8 (80% acc)         -> 0.42
      - n=100, k=80 (80% acc)       -> 0.14
    """
    n = max(0, int(total_questions or 0))
    clamped_mastery = max(0.0, min(1.0, float(mastery_score)))
    if correct_answers is None:
        k = int(round(clamped_mastery * n))
    else:
        k = int(correct_answers)
    k = max(0, min(n, k))

    alpha = k + 1.0
    beta = (n - k) + 1.0
    total = alpha + beta
    variance = (alpha * beta) / ((total * total) * (total + 1.0))
    std = math.sqrt(max(0.0, variance))
    return round(min(1.0, std / _MAX_BETA_STD), 2)

PASSED_VALIDATION_STATUSES = frozenset(
    {
        "PASSED",
        "PASSED_FILTERED",
        "RESOLVED_BY_ORCHESTRATOR",
        "RESOLVED_FILTERED",
    }
)


# Semantically equivalent pedagogical action groups shared by the validator
# and evaluation metrics (so LEARN/REMEDIATE, PRACTICE/REVISE, CHALLENGE/ADVANCE
# count as the same pedagogical intent rather than false disagreements).
ACTION_EQUIVALENCE_GROUPS = {
    "LEARN": "FOUNDATION",
    "REMEDIATE": "FOUNDATION",
    "PRACTICE": "REINFORCE",
    "REVISE": "REINFORCE",
    "CHALLENGE": "EXTEND",
    "ADVANCE": "EXTEND",
    "ASSESS": "ASSESS",
    "SWITCH_MODALITY": "SWITCH_MODALITY",
    "PAUSE": "PAUSE",
}


def canonical_action(action: str) -> str:
    normalized = action.strip().upper()
    return ACTION_EQUIVALENCE_GROUPS.get(normalized, normalized)


def is_rule_consistent(mastery: float, uncertainty: float, action: str | None) -> bool | None:
    """Checks whether a pedagogical proposal follows the stated rubric in ai/llm_gateway.py."""
    if not action:
        return None
    normalized = action.strip().upper()
    if uncertainty > 0.7:
        return normalized == "ASSESS"
    if mastery < 0.4:
        return normalized in ("LEARN", "REMEDIATE")
    if mastery >= 0.8:
        return normalized in ("ADVANCE", "CHALLENGE")
    return normalized in ("PRACTICE", "REVISE")


def is_validation_passed(validation_status: str | None) -> bool:
    if not validation_status:
        return False
    return validation_status.strip().upper() in PASSED_VALIDATION_STATUSES


def build_model_evaluation_row(
    *,
    source: str,
    requested_model: str,
    learner_state: LearnerState,
    confidence_threshold: float,
    proposals: list[InterventionProposal],
    final_action: str,
    validation_status: str,
    models_used: dict[str, str],
    models_attempted: dict[str, list[str]],
    latency_ms: float | None = None,
    run_id: str | None = None,
) -> dict:
    """Builds a privacy-safe row for public.model_evaluations (decimals in [0.0, 1.0])."""
    by_agent = {p.agent.strip().lower(): p for p in proposals}
    knowledge = by_agent.get("knowledge")
    pedagogical = by_agent.get("pedagogical")

    actual_model = (models_used.get("pedagogical") or "").strip() or "unknown"
    ped_attempts = models_attempted.get("pedagogical") or []
    orch_attempts = models_attempted.get("orchestrator") or []

    used_heuristic = any(model == "heuristic-fallback" for model in models_used.values())
    used_fallback = (
        used_heuristic
        or actual_model != requested_model
        or len(ped_attempts) > 1
        or len(orch_attempts) > 1
        or (
            bool(models_used.get("orchestrator"))
            and models_used.get("orchestrator") != requested_model
        )
    )

    agents_agreed: bool | None = None
    if knowledge is not None and pedagogical is not None:
        agents_agreed = canonical_action(knowledge.action) == canonical_action(pedagogical.action)

    rule_consistent = (
        is_rule_consistent(learner_state.mastery, learner_state.uncertainty, pedagogical.action)
        if pedagogical is not None
        else None
    )

    return {
        "source": source,
        "run_id": run_id,
        "requested_model": requested_model,
        "actual_model": actual_model,
        "used_fallback": used_fallback,
        "used_heuristic": used_heuristic,
        "mastery": round(float(learner_state.mastery), 4),
        "uncertainty": round(float(learner_state.uncertainty), 4),
        "confidence_threshold": round(float(confidence_threshold), 4),
        "knowledge_action": knowledge.action if knowledge is not None else None,
        "knowledge_confidence": (
            round(float(knowledge.confidence), 4) if knowledge is not None else None
        ),
        "pedagogical_action": pedagogical.action if pedagogical is not None else None,
        "pedagogical_confidence": (
            round(float(pedagogical.confidence), 4) if pedagogical is not None else None
        ),
        "final_action": final_action,
        "validation_status": validation_status,
        "rule_consistent": rule_consistent,
        "agents_agreed": agents_agreed,
        "validation_passed": is_validation_passed(validation_status),
        "latency_ms": round(float(latency_ms), 2) if latency_ms is not None else None,
    }
