from datetime import datetime
from typing import Any, Dict
from pydantic import BaseModel, ConfigDict

class MessageBase(BaseModel):
    role: str
    content: str

class MessageCreate(BaseModel):
    content: str

class MessageResponse(MessageBase):
    id: str
    session_id: str
    tokens_used: int
    metadata_json: Dict[str, Any] | None = None
    rating: int = 0
    feedback_text: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ChatSessionBase(BaseModel):
    title: str

class ChatSessionCreate(BaseModel):
    workspace_id: str
    title: str | None = None

class ChatSessionResponse(ChatSessionBase):
    id: str
    workspace_id: str
    user_id: str
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


from typing import List

class ChatRequest(BaseModel):
    workspace_id: str
    question: str


class SourceItem(BaseModel):
    filename: str
    page_number: int
    chunk_text: str


class ChatResponse(BaseModel):
    answer: str
    sources: List[SourceItem]
    confidence: float

