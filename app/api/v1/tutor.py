from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.services.tutor_service import tutor_service

router = APIRouter()


# ------------------------------------------------------------------ #
#  Request Schemas                                                     #
# ------------------------------------------------------------------ #
class TeachRequest(BaseModel):
    workspace_id: str
    topic: str
    step: int = 0
    simplify: bool = False


class QuizRequest(BaseModel):
    workspace_id: str
    topic: str
    quiz_type: str = "mixed"  # mcq | short | viva | mixed


class EvaluateRequest(BaseModel):
    workspace_id: str
    question: str
    user_answer: str
    topic: Optional[str] = None


class AskRequest(BaseModel):
    workspace_id: str
    question: str


class ProgressUpdateRequest(BaseModel):
    workspace_id: str
    topic: str
    score: float
    out_of: float


# ------------------------------------------------------------------ #
#  Endpoints                                                           #
# ------------------------------------------------------------------ #
@router.post("/teach")
def teach(request: TeachRequest, current_user: User = Depends(get_current_user)):
    """Return one teaching step (or a simplified re-explanation)."""
    try:
        if request.simplify:
            return tutor_service.simplify_explanation(
                workspace_id=request.workspace_id,
                topic=request.topic,
                step=request.step,
            )
        return tutor_service.teach_step(
            workspace_id=request.workspace_id,
            topic=request.topic,
            step=request.step,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/quiz")
def generate_quiz(request: QuizRequest, current_user: User = Depends(get_current_user)):
    """Generate a structured quiz (MCQ / short / viva / mixed)."""
    try:
        return tutor_service.generate_quiz(
            workspace_id=request.workspace_id,
            topic=request.topic,
            quiz_type=request.quiz_type,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/ask")
def ask_question(request: AskRequest, current_user: User = Depends(get_current_user)):
    """Answer an ad-hoc student question grounded in documents."""
    try:
        return tutor_service.ask_question(
            workspace_id=request.workspace_id,
            question=request.question,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/evaluate")
def evaluate(
    request: EvaluateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Evaluate a student's answer and update progress."""
    try:
        result = tutor_service.evaluate_answer(
            workspace_id=request.workspace_id,
            question=request.question,
            user_answer=request.user_answer,
        )
        # Auto-update progress if topic provided
        if request.topic and result.get("score") is not None:
            tutor_service.update_progress(
                db=db,
                user_id=current_user.id,
                workspace_id=request.workspace_id,
                topic=request.topic,
                score=result["score"],
                out_of=result.get("out_of", 10),
            )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/progress/update")
def update_progress(
    request: ProgressUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Manually record a quiz score and update student progress."""
    try:
        record = tutor_service.update_progress(
            db=db,
            user_id=current_user.id,
            workspace_id=request.workspace_id,
            topic=request.topic,
            score=request.score,
            out_of=request.out_of,
        )
        return {
            "topic": record.topic,
            "confidence": record.confidence,
            "is_weak": record.is_weak,
            "is_strong": record.is_strong,
            "revision_count": record.revision_count,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/progress")
def get_progress(
    workspace_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get full learning progress, weak/strong topics, and stats."""
    try:
        progress = tutor_service.get_progress(db, current_user.id, workspace_id)
        recommendations = tutor_service.get_recommendations(db, current_user.id, workspace_id)
        return {**progress, "recommendations": recommendations}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
