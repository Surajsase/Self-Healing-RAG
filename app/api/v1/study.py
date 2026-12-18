from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import List, Optional

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.services.study_service import study_service
from app.models.study import MockTestRecord, Flashcard

router = APIRouter()

class StudyRequest(BaseModel):
    workspace_id: str
    query: str

class MockTestRequest(BaseModel):
    workspace_id: str
    topic: str

class EvaluateAnswerRequest(BaseModel):
    workspace_id: str
    question: str
    user_answer: str

@router.post("/concept")
def get_concept(request: StudyRequest, current_user: User = Depends(get_current_user)):
    try:
        return study_service.generate_concept_learning(request.workspace_id, request.query)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/research")
def get_deep_research(request: StudyRequest, current_user: User = Depends(get_current_user)):
    # Re-using the deep research format for study but via study service
    try:
        # A full implementation would use a specifically tailored deep research prompt for study,
        # here we'll map it to an extended concept generation for simplicity
        return study_service.generate_concept_learning(request.workspace_id, request.query + " (detailed explanation)")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/notes")
def get_exam_notes(request: StudyRequest, current_user: User = Depends(get_current_user)):
    try:
        return study_service.generate_exam_notes(request.workspace_id, request.query)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/revision")
def get_revision_notes(request: StudyRequest, current_user: User = Depends(get_current_user)):
    try:
        return study_service.generate_revision_notes(request.workspace_id, request.query)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/questions")
def get_questions(request: StudyRequest, current_user: User = Depends(get_current_user)):
    try:
        return study_service.generate_questions(request.workspace_id, request.query)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/mock-test")
def generate_mock_test(request: MockTestRequest, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    try:
        test_data = study_service.generate_mock_test(request.workspace_id, request.topic)
        # Store test record in DB
        record = MockTestRecord(
            workspace_id=request.workspace_id,
            user_id=current_user.id,
            topic=request.topic,
            questions=test_data.get("questions", [])
        )
        db.add(record)
        db.commit()
        db.refresh(record)
        return {"id": record.id, "topic": record.topic, "questions": record.questions}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/evaluate-answer")
def evaluate_answer(request: EvaluateAnswerRequest, current_user: User = Depends(get_current_user)):
    try:
        return study_service.evaluate_answer(request.workspace_id, request.question, request.user_answer)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/flashcards")
def generate_flashcards(request: MockTestRequest, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    try:
        cards_data = study_service.generate_flashcards(request.workspace_id, request.topic)
        
        # Save to DB
        saved_cards = []
        for card in cards_data:
            c = Flashcard(
                workspace_id=request.workspace_id,
                user_id=current_user.id,
                topic=request.topic,
                question=card.get("question", ""),
                answer=card.get("answer", "")
            )
            db.add(c)
            saved_cards.append(c)
        db.commit()
        
        return [{"id": c.id, "question": c.question, "answer": c.answer, "topic": c.topic} for c in saved_cards]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
