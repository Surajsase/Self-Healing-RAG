from sqlalchemy import Column, String, ForeignKey, JSON, Integer
from sqlalchemy.orm import relationship
from app.models.base import Base, UUIDPrimaryKeyMixin, TimestampMixin

class ChatSession(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "chat_sessions"

    title = Column(String, nullable=False, default="New Chat Session")
    workspace_id = Column(String, ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(String, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)

    # Relationships
    workspace = relationship("Workspace", back_populates="chat_sessions")
    user = relationship("User", back_populates="chat_sessions")
    messages = relationship("Message", back_populates="session", cascade="all, delete-orphan")


class Message(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "messages"

    session_id = Column(String, ForeignKey("chat_sessions.id", ondelete="CASCADE"), nullable=False)
    role = Column(String, nullable=False) # system, user, assistant
    content = Column(String, nullable=False)
    tokens_used = Column(Integer, default=0, nullable=False)
    metadata_json = Column(JSON, nullable=True) # Extensible dict for self-healing metadata, chunks, etc.
    rating = Column(Integer, default=0, nullable=False) # +1 / -1
    feedback_text = Column(String, nullable=True)

    # Relationships
    session = relationship("ChatSession", back_populates="messages")
