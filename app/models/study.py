from sqlalchemy import Column, String, Integer, Float, Text, Boolean, ForeignKey, JSON
from app.models.base import Base, TimestampMixin
import uuid

class StudyAnalytics(Base, TimestampMixin):
    __tablename__ = "study_analytics"

    id = Column(String, primary_key=True, index=True, default=lambda: str(uuid.uuid4()))
    workspace_id = Column(String, ForeignKey("workspaces.id"), index=True, nullable=False)
    user_id = Column(String, ForeignKey("users.id"), index=True, nullable=False)
    
    # JSON stats
    topics_studied = Column(JSON, default=list) # List of topic names
    questions_asked = Column(Integer, default=0)
    revision_count = Column(Integer, default=0)
    weak_topics = Column(JSON, default=list)
    strong_topics = Column(JSON, default=list)
    mock_test_scores = Column(JSON, default=list) # List of {"date": "", "score": 8, "total": 10}

class MockTestRecord(Base, TimestampMixin):
    __tablename__ = "mock_test_records"

    id = Column(String, primary_key=True, index=True, default=lambda: str(uuid.uuid4()))
    workspace_id = Column(String, ForeignKey("workspaces.id"), index=True, nullable=False)
    user_id = Column(String, ForeignKey("users.id"), index=True, nullable=False)
    
    topic = Column(String, nullable=False)
    questions = Column(JSON, nullable=False) # List of questions generated
    answers = Column(JSON, nullable=True) # User answers
    evaluation = Column(JSON, nullable=True) # AI Evaluation
    score = Column(Float, nullable=True)
    total_marks = Column(Float, nullable=True)

class Flashcard(Base, TimestampMixin):
    __tablename__ = "flashcards"

    id = Column(String, primary_key=True, index=True, default=lambda: str(uuid.uuid4()))
    workspace_id = Column(String, ForeignKey("workspaces.id"), index=True, nullable=False)
    user_id = Column(String, ForeignKey("users.id"), index=True, nullable=False)
    
    topic = Column(String, nullable=False)
    question = Column(Text, nullable=False)
    answer = Column(Text, nullable=False)
    confidence_score = Column(Integer, nullable=True) # User's self-rated recall confidence
