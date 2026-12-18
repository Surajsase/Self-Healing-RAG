from datetime import datetime
from pydantic import BaseModel, ConfigDict

class DocumentBase(BaseModel):
    filename: str
    workspace_id: str
    pages: int
    status: str
    file_size: int
    mime_type: str
    error_message: str | None = None
    file_hash: str | None = None
    conflict_status: str | None = "none"

class DocumentResponse(DocumentBase):
    id: str
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
