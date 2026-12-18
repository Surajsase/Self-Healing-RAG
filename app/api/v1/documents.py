import os
import shutil
import uuid
import hashlib
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, BackgroundTasks, status
from sqlalchemy.orm import Session
from app.api.deps import get_current_user, check_editor_or_admin
from app.core.database import get_db
from app.core.config import settings
from app.core.logging import logger
from app.models.user import User
from app.models.workspace import Workspace
from app.models.document import Document
from app.schemas.document import DocumentResponse
from app.services.ingestion import process_document_background

router = APIRouter()

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".doc", ".txt", ".md", ".csv", ".xlsx", ".xls", ".pptx", ".ppt"}


def validate_file(file: UploadFile):
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File extension {ext} not allowed. Supported formats: PDF, DOCX, TXT, CSV, XLSX, PPTX"
        )


@router.post("/upload", response_model=List[DocumentResponse], status_code=status.HTTP_202_ACCEPTED)
async def upload_documents(
    background_tasks: BackgroundTasks,
    workspace_id: str = Form(...),
    files: List[UploadFile] = File(...),
    pdf_password: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(check_editor_or_admin)
):
    # Verify workspace exists and belongs to current user
    workspace = db.query(Workspace).filter(Workspace.id == workspace_id, Workspace.owner_id == current_user.id).first()
    if not workspace:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workspace not found or unauthorized access."
        )

    saved_documents = []
    
    for file in files:
        validate_file(file)
        
        # Read file contents to compute MD5 hash for structural duplicate detection
        contents = await file.read()
        file_hash = hashlib.md5(contents).hexdigest()
        await file.seek(0) # Reset stream position for saving
        
        # Check for existing duplicate files in workspace
        existing_dup = db.query(Document).filter(
            Document.workspace_id == workspace_id,
            Document.file_hash == file_hash
        ).first()
        
        conflict_status = "duplicate" if existing_dup else "none"
        
        # Unique storage path
        file_id = str(uuid.uuid4())
        ext = os.path.splitext(file.filename)[1].lower()
        storage_filename = f"{file_id}{ext}"
        storage_path = os.path.join(settings.UPLOAD_DIR, storage_filename)
        
        # Save file chunks to storage
        try:
            with open(storage_path, "wb") as f:
                shutil.copyfileobj(file.file, f)
        except Exception as e:
            logger.error(f"Failed to save file {file.filename}: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to save file: {file.filename}"
            )
        
        # Get file size
        file_size = os.path.getsize(storage_path)
        
        # Create database record with status 'processing' and calculated hash
        db_doc = Document(
            id=file_id,
            filename=file.filename,
            storage_path=storage_path,
            workspace_id=workspace_id,
            pages=0,
            status="processing",
            file_size=file_size,
            mime_type=file.content_type or "application/octet-stream",
            file_hash=file_hash,
            conflict_status=conflict_status
        )
        db.add(db_doc)
        db.commit()
        db.refresh(db_doc)
        
        saved_documents.append(db_doc)
        
        # Queue processing background task (pass password securely, never stored)
        background_tasks.add_task(process_document_background, db, db_doc.id, pdf_password)

    return saved_documents


@router.get("/", response_model=List[DocumentResponse])
def get_documents(
    workspace_id: Optional[str] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Document).join(Workspace).filter(Workspace.owner_id == current_user.id)
    
    if workspace_id:
        query = query.filter(Document.workspace_id == workspace_id)
    if status:
        query = query.filter(Document.status == status)
        
    return query.all()


@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(check_editor_or_admin)
):
    # Join on workspace to verify ownership
    doc = db.query(Document).join(Workspace).filter(
        Document.id == id,
        Workspace.owner_id == current_user.id
    ).first()
    
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found or unauthorized access."
        )
    
    # Remove file from disk
    if os.path.exists(doc.storage_path):
        try:
            os.remove(doc.storage_path)
        except Exception as e:
            logger.error(f"Error removing document file from disk: {e}")
            
    db.delete(doc)
    db.commit()
    return None


from fastapi.responses import FileResponse
from app.core.security import decode_access_token
from app.models.user import User

@router.get("/download", response_class=FileResponse)
def download_document(
    workspace_id: str,
    filename: str,
    token: str,
    db: Session = Depends(get_db)
):
    # Authenticate manually via query param for iframe compatibility
    user_id = decode_access_token(token)
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
        
    current_user = db.query(User).filter(User.id == user_id).first()
    if not current_user:
        raise HTTPException(status_code=401, detail="User not found")

    # Verify workspace ownership and find the document
    doc = db.query(Document).join(Workspace).filter(
        Document.workspace_id == workspace_id,
        Document.filename == filename,
        Workspace.owner_id == current_user.id
    ).first()
    
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found or unauthorized access."
        )
        
    if not os.path.exists(doc.storage_path):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File is missing from storage."
        )
        
    return FileResponse(
        path=doc.storage_path,
        filename=doc.filename,
        content_disposition_type="inline",
        media_type="application/pdf"
    )


from pydantic import BaseModel
from app.models.document import Chunk
from app.services.vector_service import vector_service

class DocumentIndexRequest(BaseModel):
    document_ids: List[str]


@router.post("/index", status_code=status.HTTP_200_OK)
def index_documents(
    payload: DocumentIndexRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(check_editor_or_admin)
):
    indexed_count = 0
    for doc_id in payload.document_ids:
        doc = db.query(Document).join(Workspace).filter(
            Document.id == doc_id,
            Workspace.owner_id == current_user.id
        ).first()
        if not doc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Document {doc_id} not found or unauthorized access."
            )

        chunks = db.query(Chunk).filter(Chunk.document_id == doc_id).all()
        if not chunks:
            continue

        formatted_chunks = [
            {
                "chunk_id": c.id,
                "page_number": c.page_number,
                "chunk_text": c.chunk_text
            }
            for c in chunks
        ]

        # Scan for semantic contradictions before finalizing indexing
        # Query ChromaDB for highly similar chunks from other documents in same workspace
        is_contradicting = False
        try:
            for c in chunks[:10]: # Check a sample of 10 chunks to ensure performance
                similar_chunks = vector_service.search_workspace(
                    workspace_id=doc.workspace_id,
                    query=c.chunk_text,
                    limit=3
                )
                for sim in similar_chunks:
                    meta = sim.get("metadata", {})
                    # If same chunk text matches but belongs to a different document
                    if meta.get("filename") and meta.get("filename") != doc.filename:
                        # Perform a basic contrast scan: if they share a lot of words but differ in numbers/figures
                        words_self = set(c.chunk_text.lower().split())
                        words_sim = set(sim["chunk_text"].lower().split())
                        intersection = words_self.intersection(words_sim)
                        
                        # High overlap (e.g. > 40% words overlap)
                        if len(intersection) / max(1, len(words_self)) > 0.40:
                            # Extract numbers
                            nums_self = set([int(s) for s in c.chunk_text.split() if s.isdigit()])
                            nums_sim = set([int(s) for s in sim["chunk_text"].split() if s.isdigit()])
                            if nums_self and nums_sim and nums_self != nums_sim:
                                # Numerical discrepancy on overlapping context detected!
                                is_contradicting = True
                                break
                if is_contradicting:
                    break
        except Exception as se:
            logger.error(f"Semantic conflict scanning failed: {se}")

        vector_service.index_chunks(
            workspace_id=doc.workspace_id,
            filename=doc.filename,
            chunks=formatted_chunks
        )

        doc.status = "indexed"
        if is_contradicting:
            doc.conflict_status = "contradicting"
            logger.warning(f"Semantic contradiction detected for document: {doc.filename}")
        elif doc.conflict_status != "duplicate":
            doc.conflict_status = "none"
            
        indexed_count += 1

    db.commit()
    return {"message": f"Successfully indexed {indexed_count} documents."}

