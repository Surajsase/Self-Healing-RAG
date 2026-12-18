import json
import logging
import re
from typing import List, Dict, Any
from sqlalchemy.orm import Session

from app.models.document import Document, Chunk, ChapterSummary
from app.services.llm_service import llm_service

logger = logging.getLogger("rag_platform")

class ChapterService:
    def __init__(self):
        # We will use the same system prompt to enforce structured output
        self.SYSTEM_PROMPT = """You are an expert AI Study Assistant.
Your task is to analyze a portion of a document (a chapter or section) and extract a highly structured summary.

You MUST return your response STRICTLY as a JSON object matching this exact schema:
{
  "chapter_name": "Name of the chapter or section (infer if not explicitly stated)",
  "summary": "A detailed 2-3 paragraph summary of the core concepts.",
  "key_points": {
    "important_terms": ["Term 1", "Term 2"],
    "definitions": ["Def 1", "Def 2"],
    "formulas_or_algorithms": ["Formula 1", "Algorithm 1"],
    "difficulty_level": "Beginner | Intermediate | Advanced",
    "exam_importance": "Low | Medium | High"
  },
  "revision_notes": "A concise 1-page bulleted revision sheet for quick studying."
}

CRITICAL RULES:
1. ONLY output valid JSON. No markdown formatting around the JSON block.
2. Do NOT add any extra text before or after the JSON.
3. Base all information strictly on the provided text.
"""

    def process_document(self, db: Session, document_id: str):
        """Processes a document, segments it into chapters/blocks, and generates summaries."""
        logger.info(f"[ChapterService] Starting chapter extraction for document {document_id}")
        
        chunks = db.query(Chunk).filter(Chunk.document_id == document_id).order_by(Chunk.page_number).all()
        if not chunks:
            logger.warning(f"[ChapterService] No chunks found for document {document_id}")
            return
            
        # Strategy: Group by 10-page blocks. It's safer and guarantees we stay well within context limits.
        # It also implicitly handles books without clear "Chapter" headings.
        blocks = []
        current_block = []
        start_page = chunks[0].page_number if chunks[0].page_number else 1
        
        for chunk in chunks:
            current_page = chunk.page_number if chunk.page_number else start_page
            
            # If we cross a 10-page boundary, start a new block
            if current_page - start_page >= 10 and current_block:
                blocks.append({
                    "start_page": start_page,
                    "end_page": current_page - 1,
                    "text": "\n".join(current_block)
                })
                current_block = []
                start_page = current_page
                
            current_block.append(chunk.chunk_text)
            
        # Add the last block
        if current_block:
            end_page = chunks[-1].page_number if chunks[-1].page_number else start_page
            blocks.append({
                "start_page": start_page,
                "end_page": end_page,
                "text": "\n".join(current_block)
            })

        logger.info(f"[ChapterService] Segmented document into {len(blocks)} blocks.")

        import time

        for block in blocks:
            self._process_block(db, document_id, block)
            # Sleep for 15 seconds between requests to avoid Groq 429 Too Many Requests rate limits
            logger.info("[ChapterService] Sleeping for 15 seconds to respect API rate limits...")
            time.sleep(15)
            
        logger.info(f"[ChapterService] Completed chapter extraction for document {document_id}")

    def _process_block(self, db: Session, document_id: str, block: Dict[str, Any]):
        user_prompt = f"Extract a chapter summary for the following text (Pages {block['start_page']} to {block['end_page']}):\n\n{block['text'][:25000]}"
        
        try:
            response_text = llm_service.generate_completion(
                messages=[
                    {"role": "system", "content": self.SYSTEM_PROMPT},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=0.2,
                response_format={"type": "json_object"},
                timeout=60.0
            )
            
            data = json.loads(response_text)
            
            # Extract fields
            chapter_name = data.get("chapter_name", f"Section (Pages {block['start_page']}-{block['end_page']})")
            
            # Include page range in the chapter name if it's generic
            if "page" not in chapter_name.lower():
                chapter_name = f"{chapter_name} (Pages {block['start_page']}-{block['end_page']})"
                
            summary = data.get("summary", "")
            if not isinstance(summary, str):
                if isinstance(summary, list):
                    summary = "\n\n".join([str(s) for s in summary])
                else:
                    summary = json.dumps(summary)

            key_points = json.dumps(data.get("key_points", {}))
            
            revision_notes = data.get("revision_notes", "")
            if not isinstance(revision_notes, str):
                if isinstance(revision_notes, list):
                    revision_notes = "\n".join([f"- {str(note)}" for note in revision_notes])
                elif isinstance(revision_notes, dict):
                    notes = []
                    for k, v in revision_notes.items():
                        notes.append(f"**{k}**: {v}")
                    revision_notes = "\n\n".join(notes)
                else:
                    revision_notes = json.dumps(revision_notes)
            
            # Save to DB
            chapter_summary = ChapterSummary(
                document_id=document_id,
                chapter_name=chapter_name,
                summary=summary,
                key_points=key_points,
                revision_notes=revision_notes
            )
            db.add(chapter_summary)
            db.commit()
            logger.info(f"[ChapterService] Generated summary for: {chapter_name}")
            
        except Exception as e:
            logger.error(f"[ChapterService] Failed to generate summary for block {block['start_page']}-{block['end_page']}: {e}")
            db.rollback()


chapter_service = ChapterService()
