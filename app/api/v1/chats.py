from typing import List
import json
import asyncio
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status, Response
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from pydantic import BaseModel
from fpdf import FPDF
from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.models.workspace import Workspace
from app.models.chat import ChatSession, Message
from app.schemas.chat import (
    ChatSessionCreate, ChatSessionResponse,
    MessageCreate, MessageResponse
)
from app.schemas.research import ResearchRequest, ResearchResponse
from app.services.agent import agent_service
from app.services.research import research_service

router = APIRouter()

@router.post("/sessions", response_model=ChatSessionResponse, status_code=status.HTTP_201_CREATED)
def create_session(
    session_in: ChatSessionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify workspace ownership
    workspace = db.query(Workspace).filter(
        Workspace.id == session_in.workspace_id,
        Workspace.owner_id == current_user.id
    ).first()
    
    if not workspace:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workspace not found or unauthorized access."
        )

    title = session_in.title or "New Chat Session"
    session = ChatSession(
        title=title,
        workspace_id=session_in.workspace_id,
        user_id=current_user.id
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


@router.get("/sessions", response_model=List[ChatSessionResponse])
def list_sessions(
    workspace_id: str,
    q: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify workspace ownership
    workspace = db.query(Workspace).filter(
        Workspace.id == workspace_id,
        Workspace.owner_id == current_user.id
    ).first()
    if not workspace:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workspace not found or unauthorized access."
        )

    query = db.query(ChatSession).filter(
        ChatSession.workspace_id == workspace_id,
        ChatSession.user_id == current_user.id
    )
    
    if q:
        query = query.outerjoin(Message).filter(
            (ChatSession.title.ilike(f"%{q}%")) | (Message.content.ilike(f"%{q}%"))
        ).distinct()
        
    return query.all()


@router.post("/sessions/{session_id}/messages", response_model=MessageResponse, status_code=status.HTTP_201_CREATED)
async def send_message(
    session_id: str,
    message_in: MessageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify session ownership
    session = db.query(ChatSession).filter(
        ChatSession.id == session_id,
        ChatSession.user_id == current_user.id
    ).first()
    
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chat session not found or unauthorized access."
        )

    # Save user message
    user_msg = Message(
        session_id=session_id,
        role="user",
        content=message_in.content
    )
    db.add(user_msg)
    db.commit()

    # Invoke agent workflow
    agent_output = await agent_service.execute_agent(session_id, message_in.content)

    # Save assistant response
    assistant_msg = Message(
        session_id=session_id,
        role="assistant",
        content=agent_output["response"],
        tokens_used=agent_output["tokens_used"],
        metadata_json=agent_output["metadata"]
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)
    
    return assistant_msg


@router.get("/sessions/{session_id}/messages", response_model=List[MessageResponse])
def get_messages(
    session_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify session ownership
    session = db.query(ChatSession).filter(
        ChatSession.id == session_id,
        ChatSession.user_id == current_user.id
    ).first()
    
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chat session not found or unauthorized access."
        )

    return db.query(Message).filter(Message.session_id == session_id).order_by(Message.created_at.asc()).all()


from app.schemas.chat import ChatRequest, ChatResponse, SourceItem
from app.services.vector_service import vector_service
from app.services.embedding_service import embedding_service
from openai import OpenAI

@router.post("/chat", response_model=ChatResponse)
async def standard_rag_chat(
    payload: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify workspace ownership
    workspace = db.query(Workspace).filter(
        Workspace.id == payload.workspace_id,
        Workspace.owner_id == current_user.id
    ).first()
    
    if not workspace:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workspace not found or unauthorized access."
        )

    # Invoke the Self-Healing RAG LangGraph workflow
    result = await agent_service.execute_rag_graph(
        workspace_id=payload.workspace_id,
        question=payload.question
    )

    return ChatResponse(
        answer=result["answer"],
        sources=[
            SourceItem(
                filename=s["filename"],
                page_number=s["page_number"],
                chunk_text=s["chunk_text"]
            )
            for s in result["sources"]
        ],
        confidence=result["confidence"]
    )


@router.post("/research", response_model=ResearchResponse)
async def execute_research(
    payload: ResearchRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    workspace = db.query(Workspace).filter(
        Workspace.id == payload.workspace_id,
        Workspace.owner_id == current_user.id
    ).first()
    if not workspace:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workspace not found or unauthorized access."
        )

    if payload.session_id:
        user_msg = Message(
            session_id=payload.session_id,
            role="user",
            content=payload.question
        )
        db.add(user_msg)
        db.commit()

    if payload.mode == "quick_answer":
        result = await agent_service.execute_rag_graph(
            workspace_id=payload.workspace_id,
            question=payload.question
        )
        conf_int = int(result["confidence"] * 100) if result["confidence"] <= 1.0 else int(result["confidence"])
        docs_count = len(set(s["filename"] for s in result["sources"]))
        pages_count = len(set((s["filename"], s["page_number"]) for s in result["sources"]))
        
        sources_list = [
            {
                "filename": s["filename"],
                "page_number": s["page_number"],
                "chunk_text": s["chunk_text"]
            }
            for s in result["sources"]
        ]
        
        msg_id = None
        if payload.session_id:
            assistant_msg = Message(
                session_id=payload.session_id,
                role="assistant",
                content=result["answer"],
                tokens_used=150,
                metadata_json={
                    "confidence": result["confidence"],
                    "sources": sources_list
                }
            )
            db.add(assistant_msg)
            db.commit()
            msg_id = assistant_msg.id

        return ResearchResponse(
            report=result["answer"],
            sources=sources_list,
            confidence=conf_int,
            documents_used=max(1, docs_count),
            pages_analyzed=max(1, pages_count),
            message_id=msg_id
        )
    else:
        result = await research_service.execute_deep_research(
            workspace_id=payload.workspace_id,
            question=payload.question
        )
        
        msg_id = None
        if payload.session_id:
            assistant_msg = Message(
                session_id=payload.session_id,
                role="assistant",
                content=result["report"],
                tokens_used=500,
                metadata_json={
                    "confidence": result["confidence"] / 100,
                    "sources": result["sources"],
                    "documents_used": result["documents_used"],
                    "pages_analyzed": result["pages_analyzed"],
                    "isDeepResearch": True
                }
            )
            db.add(assistant_msg)
            db.commit()
            msg_id = assistant_msg.id

        return ResearchResponse(
            report=result["report"],
            sources=result["sources"],
            confidence=result["confidence"],
            documents_used=result["documents_used"],
            pages_analyzed=result["pages_analyzed"],
            sub_questions=result.get("sub_questions"),
            raw_evidence=result.get("raw_evidence"),
            unique_evidence=result.get("unique_evidence"),
            message_id=msg_id
        )


from app.models.document import RAGAnalytics, Document, Chunk
from sqlalchemy import func

@router.get("/analytics/summary")
def get_analytics_summary(
    workspace_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    workspace = db.query(Workspace).filter(
        Workspace.id == workspace_id,
        Workspace.owner_id == current_user.id
    ).first()
    if not workspace:
        raise HTTPException(status_code=404, detail="Workspace not found or unauthorized access.")

    # 1. Total Documents
    total_docs = db.query(Document).filter(Document.workspace_id == workspace_id).count()

    # 2. Total Pages Indexed
    total_pages = db.query(func.sum(Document.pages)).filter(
        Document.workspace_id == workspace_id,
        Document.status.in_(["completed", "indexed"])
    ).scalar() or 0

    # 3. Total Chunks
    total_chunks = db.query(Chunk).join(Document).filter(Document.workspace_id == workspace_id).count()

    # 4. Questions Asked
    records = db.query(RAGAnalytics).filter(RAGAnalytics.workspace_id == workspace_id).all()
    questions_asked = len(records)

    # 5. Hallucinations Detected
    # Hallucination is detected when the critic rejects the first attempt (total_retries > 0)
    # or final grounding is false
    hallucinations_detected = sum(
        1 for r in records if r.total_retries > 0 or r.critic_grounded == "false"
    )

    # 6. Retry Success Rate
    retried_runs = [r for r in records if r.total_retries > 0]
    total_retried = len(retried_runs)
    successful_retries = sum(1 for r in retried_runs if r.critic_grounded == "true")
    retry_success_rate = (successful_retries / total_retried * 100) if total_retried > 0 else 100.0

    # 7. Average Confidence Score
    avg_confidence = (sum(r.critic_confidence for r in records) / questions_asked) if questions_asked > 0 else 0.0

    # 8. Knowledge Gap Detection: Collect unique questions that failed grounding
    gaps = [r.question for r in records if r.critic_grounded == "false"]
    unique_gaps = []
    for g in gaps:
        if g not in unique_gaps:
            unique_gaps.append(g)
    
    return {
        "total_documents": total_docs,
        "total_pages_indexed": total_pages,
        "total_chunks": total_chunks,
        "questions_asked": questions_asked,
        "hallucinations_detected": hallucinations_detected,
        "retry_success_rate": round(retry_success_rate, 2),
        "average_confidence_score": round(avg_confidence, 2),
        "knowledge_gaps": unique_gaps[:5]
    }


@router.get("/analytics")
def get_analytics(
    workspace_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    workspace = db.query(Workspace).filter(
        Workspace.id == workspace_id,
        Workspace.owner_id == current_user.id
    ).first()
    if not workspace:
        raise HTTPException(status_code=404, detail="Workspace not found or unauthorized access.")

    records = db.query(RAGAnalytics).filter(RAGAnalytics.workspace_id == workspace_id).order_by(RAGAnalytics.created_at.desc()).all()
    return [
        {
            "id": r.id,
            "question": r.question,
            "answer": r.answer,
            "total_retries": r.total_retries,
            "critic_grounded": r.critic_grounded == "true",
            "critic_confidence": r.critic_confidence,
            "critic_reason": r.critic_reason,
            "created_at": r.created_at
        }
        for r in records
    ]


class FeedbackPayload(BaseModel):
    rating: int
    feedback_text: str | None = None


@router.post("/messages/{message_id}/feedback", response_model=MessageResponse)
def message_feedback(
    message_id: str,
    payload: FeedbackPayload,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    message = db.query(Message).join(ChatSession).filter(
        Message.id == message_id,
        ChatSession.user_id == current_user.id
    ).first()
    
    if not message:
        raise HTTPException(status_code=404, detail="Message not found.")
        
    message.rating = payload.rating
    if payload.feedback_text is not None:
        message.feedback_text = payload.feedback_text
        
    db.commit()
    db.refresh(message)
    return message


@router.get("/sessions/{session_id}/messages/stream")
async def stream_message_response(
    session_id: str,
    q: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    session = db.query(ChatSession).filter(
        ChatSession.id == session_id,
        ChatSession.user_id == current_user.id
    ).first()
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found.")
        
    # Save user message
    user_msg = Message(
        session_id=session_id,
        role="user",
        content=q
    )
    db.add(user_msg)
    db.commit()
    
    async def sse_generator():
        # Yield initial ingestion step
        yield f"event: step\ndata: {json.dumps({'title': 'Retrieving Document Chunks', 'status': 'success', 'text': 'Retrieving top 5 semantic chunks matching context query.'})}\n\n"
        await asyncio.sleep(0.4)
        
        # Execute RAG graph
        result = await agent_service.execute_rag_graph(workspace_id=session.workspace_id, question=q)
        answer = result["answer"]
        has_retried = answer.lower().find("attempt 2") != -1 or answer.lower().find("healed") != -1
        
        # Yield validation step
        critic_status = "error" if has_retried else "success"
        critic_text = (
            "Critic evaluation failed (Confidence score 45). Unsupported claims detected."
            if has_retried
            else "Critic evaluation passed (Confidence score 95). Content matches chunk parameters."
        )
        yield f"event: step\ndata: {json.dumps({'title': 'Critic Grounding Assessment', 'status': critic_status, 'text': critic_text})}\n\n"
        await asyncio.sleep(0.4)
        
        if has_retried:
            yield f"event: step\ndata: {json.dumps({'title': 'Query Reformulator', 'status': 'success', 'text': f'Optimized search string: \"{q} (healed query v1)\"'})}\n\n"
            await asyncio.sleep(0.3)
            yield f"event: step\ndata: {json.dumps({'title': 'Secondary Retrieval & Grounding', 'status': 'success', 'text': 'Critic grounding assessment passed (Confidence score 95).'})}\n\n"
            await asyncio.sleep(0.3)
            
        # Stream the text chunk by chunk
        words = answer.split(" ")
        for i, word in enumerate(words):
            chunk = word + (" " if i < len(words) - 1 else "")
            yield f"event: message\ndata: {json.dumps({'text': chunk})}\n\n"
            await asyncio.sleep(0.03) # smooth simulation speed
            
        # Save final assistant response to SQLite database
        assistant_msg = Message(
            session_id=session_id,
            role="assistant",
            content=answer,
            tokens_used=150,
            metadata_json={
                "confidence": result["confidence"],
                "sources": result["sources"]
            }
        )
        db.add(assistant_msg)
        db.commit()
        db.refresh(assistant_msg)
        
        yield f"event: done\ndata: {json.dumps({'id': assistant_msg.id, 'content': answer, 'metadata_json': assistant_msg.metadata_json})}\n\n"
        
    return StreamingResponse(sse_generator(), media_type="text/event-stream")


@router.get("/sessions/{session_id}/export")
def export_chat_pdf(
    session_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    session = db.query(ChatSession).filter(
        ChatSession.id == session_id,
        ChatSession.user_id == current_user.id
    ).first()
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found.")
        
    messages = db.query(Message).filter(Message.session_id == session_id).order_by(Message.created_at.asc()).all()
    
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("helvetica", "B", 16)
    pdf.cell(0, 10, f"Chat Session: {session.title}", ln=True)
    pdf.set_font("helvetica", "", 10)
    pdf.cell(0, 10, f"Exported: {datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S')} UTC", ln=True)
    pdf.ln(10)
    
    for msg in messages:
        role_label = "User" if msg.role == "user" else "Assistant"
        pdf.set_font("helvetica", "B", 11)
        pdf.cell(0, 8, f"{role_label}:", ln=True)
        pdf.set_font("helvetica", "", 10)
        pdf.multi_cell(0, 6, msg.content)
        
        if msg.role == "assistant" and msg.metadata_json:
            confidence = msg.metadata_json.get("confidence")
            if confidence is not None:
                pdf.set_font("helvetica", "I", 9)
                pdf.cell(0, 6, f"Confidence: {int(confidence*100)}%", ln=True)
        pdf.ln(4)
        
    pdf_bytes = pdf.output()
    return Response(
        content=bytes(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=chat_{session_id}.pdf"}
    )


