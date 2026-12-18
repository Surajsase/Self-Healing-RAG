from datetime import datetime
from pydantic import BaseModel, ConfigDict

class ChunkResponse(BaseModel):
    id: str
    document_id: str
    page_number: int | None = None
    chunk_text: str
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
