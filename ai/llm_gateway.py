import json
import os
from litellm import completion
from packages.schemas.state import InterventionProposal, LearnerState

DEFAULT_MODEL = "mistral/open-mistral-nemo"
FALLBACK_MODELS = [
    "groq/llama-3.3-70b-versatile",
    "groq/llama-3.1-8b-instant",
    "mistral/open-mistral-nemo",
]
PROVIDER_KEY_ENV = {
    "mistral/": "MISTRAL_API_KEY",
    "groq/": "GROQ_API_KEY",
    "openrouter/": "OPENROUTER_API_KEY",
}
VALID_ACTIONS = [
    "LEARN",
    "PRACTICE",
    "ASSESS",
    "REVISE",
    "REMEDIATE",
    "CHALLENGE",
    "ADVANCE",
    "SWITCH_MODALITY",
    "PAUSE",
]


def _has_provider_key(model_name: str) -> bool:
    for prefix, env_name in PROVIDER_KEY_ENV.items():
        if model_name.startswith(prefix):
            val = os.getenv(env_name, "").strip()
            return bool(val and not val.startswith("your_"))
    return True


def _build_model_chain(primary_model: str) -> list[str]:
    ordered = [primary_model or DEFAULT_MODEL, *FALLBACK_MODELS]
    deduped: list[str] = []
    for model in ordered:
        if model and model not in deduped:
            deduped.append(model)
    configured = [model for model in deduped if _has_provider_key(model)]
    return configured or deduped[:1]


def generate_pedagogical_proposal(learner_state: LearnerState, settings: dict = {}) -> InterventionProposal:
    """Uses the primary LLM (default: Mistral) with automatic fallback across configured providers."""
    model_name = settings.get("model", DEFAULT_MODEL)

    prompt = f"""
    You are a Pedagogical Agent in an adaptive learning system.
    Based on the learner's state, propose the next best educational intervention.
    
    Learner State: 
    - Mastery: {learner_state.mastery}
    - Uncertainty: {learner_state.uncertainty}
    - Concept ID: {learner_state.concept_id}
    
    Rules:
    - If uncertainty is high (>0.7), suggest ASSESS to gather more data.
    - If mastery is low (<0.4), suggest LEARN or REMEDIATE.
    - If mastery is high (>0.8), suggest ADVANCE or CHALLENGE.
    - Otherwise, suggest PRACTICE or REVISE.
    
    Output exactly in this JSON schema:
    {{
      "agent": "pedagogical",
      "action": "LEARN|PRACTICE|ASSESS|REVISE|REMEDIATE|CHALLENGE|ADVANCE|SWITCH_MODALITY|PAUSE",
      "confidence": 0.0-1.0,
      "reasoning": "brief string"
    }}
    """

    for idx, candidate in enumerate(_build_model_chain(model_name)):
        try:
            if idx > 0:
                print(f"Attempting pedagogical fallback with {candidate}...")
            response = completion(
                model=candidate,
                messages=[{"role": "user", "content": prompt}],
                response_format={"type": "json_object"},
                temperature=0.1,
            )
            content = response.choices[0].message.content
            return InterventionProposal.model_validate_json(content)
        except Exception as e:
            label = "Pedagogical Gateway Error" if idx == 0 else "Pedagogical Fallback Error"
            print(f"{label} ({candidate}): {e}")

    return InterventionProposal(
        agent="pedagogical",
        action="ASSESS" if learner_state.uncertainty > 0.7 else "PRACTICE",
        confidence=0.5,
        reasoning="Fallback due to LLM Gateway error.",
    )


def orchestrate_conflict(learner_state: LearnerState, proposals: list[InterventionProposal], settings: dict = {}) -> str:
    """Uses the primary LLM (default: Mistral) with automatic fallback to resolve agent conflicts."""
    model_name = settings.get("model", DEFAULT_MODEL)
    proposals_json = [p.model_dump() for p in proposals]

    prompt = f"""
    You are the Chief Orchestrator of an adaptive learning system.
    Different specialized agents have proposed conflicting interventions for the learner.
    
    Learner State:
    - Mastery: {learner_state.mastery}
    - Uncertainty: {learner_state.uncertainty}
    
    Agent Proposals:
    {json.dumps(proposals_json, indent=2)}
    
    Your task:
    Select the single best final action from the proposals. 
    If the learner's uncertainty is >0.6 and the proposals fundamentally conflict (e.g. ADVANCE vs REVISE), you MUST choose ASSESS to trigger a diagnostic.
    
    Reply ONLY with the exact string of the chosen action (e.g., ASSESS, PRACTICE, REVISE).
    """

    for idx, candidate in enumerate(_build_model_chain(model_name)):
        try:
            if idx > 0:
                print(f"Attempting orchestrator fallback with {candidate}...")
            response = completion(
                model=candidate,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.1,
            )
            action = response.choices[0].message.content.strip().upper()
            if action in VALID_ACTIONS:
                return action
            return "ASSESS"
        except Exception as e:
            label = "Orchestrator Gateway Error" if idx == 0 else "Orchestrator Fallback Error"
            print(f"{label} ({candidate}): {e}")

    return "ASSESS"  # Safest fallback when all providers fail
