from pydantic import BaseModel
from typing import List, Dict, Any

class ResearchRequest(BaseModel):
    workspace_id: str
    question: str
    mode: str = "deep_research" # quick_answer, deep_research
    session_id: str | None = None

class SourceRef(BaseModel):
    filename: str
    page_number: int
    chunk_text: str

class ResearchResponse(BaseModel):
    report: str
    sources: List[SourceRef]
    confidence: int
    documents_used: int
    pages_analyzed: int
    sub_questions: List[str] | None = None
    raw_evidence: List[Dict[str, Any]] | None = None
    unique_evidence: List[Dict[str, Any]] | None = None
    message_id: str | None = None
