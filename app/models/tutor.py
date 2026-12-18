from sqlalchemy import Column, String, Integer, Float, Boolean, DateTime, JSON, ForeignKey
from sqlalchemy.sql import func
from app.models.base import Base, TimestampMixin
import uuid


class StudentProgress(Base, TimestampMixin):
    __tablename__ = "student_progress"

    id = Column(String, primary_key=True, index=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    workspace_id = Column(String, ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False)

    topic = Column(String, nullable=False, index=True)
    confidence = Column(Float, default=0.5, nullable=False)  # 0.0 – 1.0
    revision_count = Column(Integer, default=0, nullable=False)
    quiz_scores = Column(JSON, default=list)  # [{score, total, date}]
    is_weak = Column(Boolean, default=False, nullable=False)
    is_strong = Column(Boolean, default=False, nullable=False)
    last_studied_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=True)


class TutorSession(Base, TimestampMixin):
    __tablename__ = "tutor_sessions"

    id = Column(String, primary_key=True, index=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    workspace_id = Column(String, ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False)

    topic = Column(String, nullable=False)
    current_step = Column(Integer, default=0, nullable=False)  # 0=Intro 1=Core 2=Examples 3=Apps 4=Quiz
    completed = Column(Boolean, default=False, nullable=False)
