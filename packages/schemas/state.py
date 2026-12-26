from typing import Literal, TypedDict
from pydantic import BaseModel, Field

class LearnerState(BaseModel):
    mastery: float = Field(default=0.0, ge=0.0, le=1.0, description="Estimated mastery [0, 1]")
    uncertainty: float = Field(default=1.0, ge=0.0, le=1.0, description="Uncertainty of mastery [0, 1]")
    concept_id: str = Field(..., min_length=1, max_length=64, pattern=r"^[a-zA-Z0-9_-]+$")

class InterventionProposal(BaseModel):
    agent: str = Field(..., min_length=1, max_length=64, description="Name of the agent making the proposal")
    action: Literal["LEARN", "PRACTICE", "ASSESS", "REVISE", "REMEDIATE", "CHALLENGE", "ADVANCE", "SWITCH_MODALITY", "PAUSE"] = Field(description="The selected intervention action")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Confidence in the proposal [0, 1]")
    reasoning: str = Field(..., min_length=1, max_length=1000, description="Reasoning behind the proposal")

class OrchestrationState(TypedDict):
    learner_state: LearnerState
    proposals: list[InterventionProposal]
    final_action: str
    validation_status: str
    settings: dict
    filtered_agents: list[str]
    models_used: dict[str, str]
    models_attempted: dict[str, list[str]]
