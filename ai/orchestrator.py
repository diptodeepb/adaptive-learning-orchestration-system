from langgraph.graph import StateGraph, START, END
from packages.schemas.state import OrchestrationState
from ai.agents.knowledge import knowledge_agent
from ai.agents.pedagogical import pedagogical_agent
from ai.llm_gateway import orchestrate_conflict
from ai.metrics import canonical_action as _canonical_action


def deterministic_validator(state: OrchestrationState) -> dict:
    """
    Validates proposals against the configured confidence_threshold and invokes
    the LLM orchestrator if qualifying proposals disagree.
    """
    proposals = state.get("proposals", [])
    ls = state["learner_state"]
    settings = state.get("settings", {})

    raw_threshold = settings.get("confidence_threshold", 0.7)
    try:
        threshold = max(0.0, min(1.0, float(raw_threshold)))
    except (TypeError, ValueError):
        threshold = 0.7

    if not proposals:
        return {
            "final_action": "NONE",
            "validation_status": "FAILED_NO_PROPOSALS",
            "filtered_agents": [],
            "models_used": dict(settings.get("models_used", {})),
            "models_attempted": {k: list(v) for k, v in settings.get("models_attempted", {}).items()},
        }

    eligible = [p for p in proposals if p.confidence >= threshold]
    filtered_agents = [p.agent for p in proposals if p.confidence < threshold]

    if not eligible:
        return {
            "final_action": "ASSESS",
            "validation_status": "BELOW_CONFIDENCE_THRESHOLD",
            "filtered_agents": filtered_agents,
            "models_used": dict(settings.get("models_used", {})),
            "models_attempted": {k: list(v) for k, v in settings.get("models_attempted", {}).items()},
        }

    canonical_actions = [_canonical_action(p.action) for p in eligible]
    has_disagreement = len(set(canonical_actions)) > 1

    # If qualifying proposals disagree, invoke the LLM orchestrator on eligible ones only
    if has_disagreement:
        final_action = orchestrate_conflict(ls, eligible, settings)
        status = "RESOLVED_FILTERED" if filtered_agents else "RESOLVED_BY_ORCHESTRATOR"
    else:
        best_proposal = max(eligible, key=lambda p: p.confidence)
        final_action = best_proposal.action
        status = "PASSED_FILTERED" if filtered_agents else "PASSED"

    return {
        "final_action": final_action,
        "validation_status": status,
        "filtered_agents": filtered_agents,
        "models_used": dict(settings.get("models_used", {})),
        "models_attempted": {k: list(v) for k, v in settings.get("models_attempted", {}).items()},
    }

# --- LangGraph Setup ---
workflow = StateGraph(OrchestrationState)

# Add agents
workflow.add_node("knowledge_agent", knowledge_agent)
workflow.add_node("pedagogical_agent", pedagogical_agent)
workflow.add_node("validator", deterministic_validator)

# Simple linear execution for now
workflow.add_edge(START, "knowledge_agent")
workflow.add_edge("knowledge_agent", "pedagogical_agent")
workflow.add_edge("pedagogical_agent", "validator")
workflow.add_edge("validator", END)

orchestrator_app = workflow.compile()
