from sqlalchemy import Column, String, Integer, ForeignKey
from sqlalchemy.orm import relationship, backref
from app.models.base import Base, UUIDPrimaryKeyMixin, TimestampMixin

class Document(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "documents"

    filename = Column(String, nullable=False)
    storage_path = Column(String, nullable=False)
    workspace_id = Column(String, ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    pages = Column(Integer, default=0, nullable=False)
    status = Column(String, default="processing", nullable=False) # processing, completed, failed
    file_size = Column(Integer, nullable=False) # Size in bytes
    mime_type = Column(String, nullable=False)
    error_message = Column(String, nullable=True)
    file_hash = Column(String, nullable=True) # MD5 hash to prevent duplicate structural uploads
    conflict_status = Column(String, default="none", nullable=False) # none, duplicate, contradicting

    # Relationships
    workspace = relationship("Workspace", back_populates="documents")
    chunks = relationship("Chunk", back_populates="document", cascade="all, delete-orphan")


class Chunk(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "chunks"

    document_id = Column(String, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    page_number = Column(Integer, nullable=True)
    chunk_text = Column(String, nullable=False)

    # Relationships
    document = relationship("Document", back_populates="chunks")


class RAGAnalytics(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "rag_analytics"

    workspace_id = Column(String, ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False)
    question = Column(String, nullable=False)
    answer = Column(String, nullable=True)
    total_retries = Column(Integer, default=0, nullable=False)
    critic_grounded = Column(String, nullable=False) # "true" or "false"
    critic_confidence = Column(Integer, default=0, nullable=False)
    critic_reason = Column(String, nullable=True)


class ChapterSummary(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "chapter_summaries"

    document_id = Column(String, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    chapter_name = Column(String, nullable=False)
    summary = Column(String, nullable=False)
    key_points = Column(String, nullable=True) # Stored as JSON string
    revision_notes = Column(String, nullable=True)

    # Relationships
    document = relationship("Document", backref=backref("chapter_summaries", cascade="all, delete-orphan"))
