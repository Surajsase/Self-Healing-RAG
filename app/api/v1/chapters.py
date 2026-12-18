from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.models.document import ChapterSummary

router = APIRouter()

@router.get("")
def list_chapters(document_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Get all chapter summaries for a document."""
    chapters = db.query(ChapterSummary).filter(ChapterSummary.document_id == document_id).order_by(ChapterSummary.created_at).all()
    
    # We omit the full summary here to save bandwidth if there are many chapters
    return [
        {
            "id": c.id,
            "chapter_name": c.chapter_name,
            "created_at": c.created_at
        }
        for c in chapters
    ]

@router.get("/{chapter_id}")
def get_chapter_summary(chapter_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Get the full details of a specific chapter."""
    chapter = db.query(ChapterSummary).filter(ChapterSummary.id == chapter_id).first()
    if not chapter:
        raise HTTPException(status_code=404, detail="Chapter not found")
        
    return {
        "id": chapter.id,
        "document_id": chapter.document_id,
        "chapter_name": chapter.chapter_name,
        "summary": chapter.summary,
        "key_points": chapter.key_points,
        "revision_notes": chapter.revision_notes,
        "created_at": chapter.created_at
    }

from fastapi.responses import FileResponse
from app.services.audio_service import audio_service
import os

@router.get("/{chapter_id}/audio")
def get_chapter_audio(chapter_id: str, db: Session = Depends(get_db)):
    """Generate and return TTS audio for the chapter's revision notes."""
    chapter = db.query(ChapterSummary).filter(ChapterSummary.id == chapter_id).first()
    if not chapter:
        raise HTTPException(status_code=404, detail="Chapter not found")
        
    try:
        # We only read the revision notes (the 1-page summary)
        text_to_read = f"Summary for {chapter.chapter_name}. " + (chapter.revision_notes or "No summary available.")
        
        filepath = audio_service.generate_audio(text_to_read)
        
        if not os.path.exists(filepath):
            raise HTTPException(status_code=500, detail="Failed to generate audio file")
            
        return FileResponse(
            path=filepath,
            media_type="audio/mpeg",
            filename=f"summary_{chapter_id}.mp3"
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
