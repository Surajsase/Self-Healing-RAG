import json
import logging
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from sqlalchemy.orm import Session

from app.services.llm_service import llm_service
from app.services.vector_service import vector_service
from app.models.tutor import StudentProgress, TutorSession

logger = logging.getLogger("rag_platform")

STEP_NAMES = [
    "Introduction",
    "Core Concepts",
    "Examples",
    "Applications",
    "Quiz & Review",
]

# ─── STRICT DOCUMENT-GROUNDED SYSTEM PROMPT ────────────────────────────────
TUTOR_SYSTEM_PROMPT = """You are an AI Tutor who teaches EXCLUSIVELY from the student's uploaded documents.

STRICT RULES — you must follow all of them:
1. Every fact, definition, example, or claim MUST be cited with [Source: <filename>, Page <N>].
2. If a piece of information comes from the document, cite it immediately inline, e.g.:
   "Convolutional layers apply filters to detect features [Source: cnn_notes.pdf, Page 3]."
3. CRITICAL: If the document context does NOT contain information about the requested topic, you MUST reply EXACTLY with:
   "⚠️ This topic is not covered in your uploaded documents. Please upload relevant material to learn about it."
   Do NOT use general knowledge. Do NOT attempt to answer anyway.
4. Never invent facts, formulas, or examples that are not in the provided context.
5. If you do provide an answer from the documents, always include a ## Sources section listing all cited documents and pages.
"""

STEP_PROMPTS = [
    # Step 0 – Introduction
    (
        "CONTEXT FROM UPLOADED DOCUMENTS:\n{context}\n\n"
        "TASK: Write a clear, engaging **Introduction** to: '{topic}'\n\n"
        "Requirements:\n"
        "- 3–4 paragraphs covering: what it is, why it matters, where it fits in the bigger picture.\n"
        "- Every sentence that references document content MUST include an inline citation [Source: filename, Page N].\n"
        "- Use simple, student-friendly language.\n"
        "- Include a ## Sources section at the end.\n"
        "- End with: '**Ready to go deeper? Click \"Next Step\" to learn the Core Concepts, "
        "or \"Explain Simpler\" if you need a gentler introduction.**'"
    ),
    # Step 1 – Core Concepts
    (
        "CONTEXT FROM UPLOADED DOCUMENTS:\n{context}\n\n"
        "TASK: Teach the **Core Concepts** of '{topic}'\n\n"
        "Requirements:\n"
        "- Use ## headings for each major concept found in the documents.\n"
        "- Every definition, formula, or key point MUST have an inline citation [Source: filename, Page N].\n"
        "- If the topic has a workflow or architecture described in the documents, include a ```mermaid``` diagram.\n"
        "- Include a ## Sources section at the end.\n"
        "- End with: '**Core concepts clear? Click \"Next Step\" to see Examples from your documents, "
        "or \"Explain Simpler\" for a friendlier breakdown.**'"
    ),
    # Step 2 – Examples
    (
        "CONTEXT FROM UPLOADED DOCUMENTS:\n{context}\n\n"
        "TASK: Present **Worked Examples** for '{topic}' taken directly from the uploaded documents.\n\n"
        "Requirements:\n"
        "- Show 2–3 examples that are explicitly found in or derivable from the document context.\n"
        "- Cite the source for every example [Source: filename, Page N].\n"
        "- Walk through each example step by step.\n"
        "- Use code blocks if the documents contain code samples.\n"
        "- Include a ## Sources section at the end.\n"
        "- End with: '**Examples clear? Click \"Next Step\" to see Real-World Applications, "
        "or \"Explain Simpler\" to revisit.**'"
    ),
    # Step 3 – Applications
    (
        "CONTEXT FROM UPLOADED DOCUMENTS:\n{context}\n\n"
        "TASK: Explain **Real-World Applications** of '{topic}' as described in the uploaded documents.\n\n"
        "Requirements:\n"
        "- Cover at least 3 applications mentioned or implied in the documents.\n"
        "- Every application point MUST be cited [Source: filename, Page N].\n"
        "- Explain how each application connects to the core concepts.\n"
        "- Include a ## Sources section at the end.\n"
        "- End with: '**Ready to test your knowledge? Click \"Start Quiz\" to take the quiz!**'"
    ),
    # Step 4 – Quiz
    (
        "CONTEXT FROM UPLOADED DOCUMENTS:\n{context}\n\n"
        "TASK: Generate a comprehension quiz on '{topic}' using ONLY questions that can be answered "
        "directly from the provided document context.\n\n"
        "Generate exactly 3 questions:\n"
        "1. Q1 (MCQ) — One MCQ with options A, B, C, D. Mark the correct answer. "
        "The question and answer MUST be based on the documents.\n"
        "2. Q2 (Short Answer) — A short-answer question solvable from the documents (2–3 sentences expected).\n"
        "3. Q3 (Application) — Apply a concept from the documents to a scenario.\n\n"
        "For each question, note which source it comes from in parentheses, e.g. (from: filename.pdf, Page 4).\n\n"
        "Format clearly with Q1, Q2, Q3 headings.\n"
        "End with: '**Submit your answers in the Evaluate tab to get your score!**'"
    ),
]

SIMPLIFY_PROMPT = (
    "CONTEXT FROM UPLOADED DOCUMENTS:\n{context}\n\n"
    "The student did NOT understand the previous explanation of '{topic}' at Step: {step_name}.\n\n"
    "Re-explain using ONLY the document context, but much more simply:\n"
    "- Use a real-world analogy or comparison.\n"
    "- Use very short sentences.\n"
    "- Avoid jargon — define every technical term.\n"
    "- Still cite every fact [Source: filename, Page N].\n"
    "- Add a simple ```mermaid``` diagram if it helps understanding.\n"
    "- Include a ## Sources section at the end.\n"
    "End with: '**Clearer now? Click \"Next Step\" to continue.**'"
)

# ─── QUIZ TYPE PROMPTS ──────────────────────────────────────────────────────
QUIZ_TYPE_INSTRUCTIONS = {
    "mcq": (
        "Generate 5 MCQ questions on '{topic}' based STRICTLY on the provided document context below.\n"
        "Each question must be answerable from the documents. Add (Source: filename, Page N) after each question.\n"
        "Return as JSON:\n"
        "{{\"questions\": [{{\"type\": \"mcq\", \"question\": \"...(Source: X, Page N)\", "
        "\"options\": {{\"A\":\"...\",\"B\":\"...\",\"C\":\"...\",\"D\":\"...\"}}, \"correct_answer\": \"A\"}}]}}"
    ),
    "short": (
        "Generate 5 short-answer questions on '{topic}' based STRICTLY on the provided document context below.\n"
        "Each question must be answerable from the documents. Add (Source: filename, Page N) after each question.\n"
        "Return as JSON:\n"
        "{{\"questions\": [{{\"type\": \"short\", \"question\": \"...(Source: X, Page N)\", \"expected_length\": \"2-3 sentences\"}}]}}"
    ),
    "viva": (
        "Generate 5 viva/oral questions on '{topic}' based STRICTLY on the provided document context below.\n"
        "These should test deep understanding of what is in the documents. Add (Source: filename, Page N) after each.\n"
        "Return as JSON:\n"
        "{{\"questions\": [{{\"type\": \"viva\", \"question\": \"...(Source: X, Page N)\"}}]}}"
    ),
    "mixed": (
        "Generate a mixed quiz on '{topic}' using STRICTLY the provided document context below.\n"
        "Include: 3 MCQs (A/B/C/D + correct_answer), 2 short-answer, 2 viva questions.\n"
        "Every question must be answerable from the documents. Add (Source: filename, Page N) after each.\n"
        "Return as JSON:\n"
        "{{\"questions\": [{{\"type\": \"mcq\"|\"short\"|\"viva\", \"question\": \"...(Source: X, Page N)\", "
        "\"options\": {{\"A\":\"...\",\"B\":\"...\",\"C\":\"...\",\"D\":\"...\"}} (MCQ only), "
        "\"correct_answer\": \"A\" (MCQ only)}}]}}"
    ),
}


class TutorService:

    def _retrieve_context(self, topic: str, workspace_id: str, limit: int = 10) -> str:
        """Retrieve chunks and format with clear source citations."""
        chunks = vector_service.search_workspace(workspace_id, topic, limit=limit)
        if not chunks:
            return "⚠️ NO DOCUMENTS FOUND: Your workspace has no indexed documents on this topic. Please upload and index relevant PDFs first."
        parts = []
        for chunk in chunks:
            meta = chunk.get("metadata", {})
            filename = meta.get("filename", "unknown")
            page = meta.get("page_number", 1)
            text = chunk.get("chunk_text", "").strip()
            parts.append(f"[Source: {filename}, Page {page}]\n{text}")
        return "\n\n---\n\n".join(parts)

    def _retrieve_chunks_raw(self, topic: str, workspace_id: str, limit: int = 10) -> List[Dict]:
        """Return raw chunks for source listing."""
        return vector_service.search_workspace(workspace_id, topic, limit=limit)

    def _extract_sources(self, chunks: List[Dict]) -> List[Dict]:
        seen, sources = set(), []
        for c in chunks:
            meta = c.get("metadata", {})
            key = f"{meta.get('filename')}_{meta.get('page_number')}"
            if key not in seen:
                seen.add(key)
                sources.append({
                    "filename": meta.get("filename", "unknown"),
                    "page_number": meta.get("page_number", 1),
                })
        return sources

    # ──────────────────────────────────────────────────────────────────────
    #  Teaching Steps
    # ──────────────────────────────────────────────────────────────────────
    def teach_topic(self, workspace_id: str, topic: str) -> Dict[str, Any]:
        """Convenience method to teach a topic dynamically for the manager agent."""
        return self.teach_step(workspace_id=workspace_id, topic=topic, step=0)

    def teach_step(self, workspace_id: str, topic: str, step: int) -> Dict[str, Any]:
        step = max(0, min(step, 4))
        chunks = self._retrieve_chunks_raw(topic, workspace_id)
        context = self._retrieve_context(topic, workspace_id)

        if "NO DOCUMENTS FOUND" in context:
            return {
                "step": step,
                "step_name": STEP_NAMES[step],
                "content": (
                    "## ⚠️ No Documents Found\n\n"
                    "Your workspace does not have any indexed documents on this topic.\n\n"
                    "**Please upload and index relevant PDF/document files first**, then come back to start your lesson."
                ),
                "sources": [],
                "total_steps": len(STEP_NAMES),
            }

        user_prompt = STEP_PROMPTS[step].format(topic=topic, context=context)
        content = llm_service.generate_completion(
            messages=[
                {"role": "system", "content": TUTOR_SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.2,
            timeout=40.0
        )
        return {
            "step": step,
            "step_name": STEP_NAMES[step],
            "content": content,
            "sources": self._extract_sources(chunks),
            "total_steps": len(STEP_NAMES),
        }

    def simplify_explanation(self, workspace_id: str, topic: str, step: int) -> Dict[str, Any]:
        step = max(0, min(step, 4))
        chunks = self._retrieve_chunks_raw(topic, workspace_id)
        context = self._retrieve_context(topic, workspace_id)

        user_prompt = SIMPLIFY_PROMPT.format(
            topic=topic, step_name=STEP_NAMES[step], context=context
        )
        content = llm_service.generate_completion(
            messages=[
                {"role": "system", "content": TUTOR_SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.3,
            timeout=40.0
        )
        return {
            "step": step,
            "step_name": STEP_NAMES[step],
            "content": content,
            "sources": self._extract_sources(chunks),
            "simplified": True,
        }

    # ──────────────────────────────────────────────────────────────────────
    #  Quiz Generation
    # ──────────────────────────────────────────────────────────────────────
    def generate_quiz(self, workspace_id: str, topic: str, quiz_type: str = "mixed", count: int = 5) -> Dict[str, Any]:
        chunks = self._retrieve_chunks_raw(topic, workspace_id)
        context = self._retrieve_context(topic, workspace_id)

        if "NO DOCUMENTS FOUND" in context:
            return {
                "topic": topic,
                "quiz_type": quiz_type,
                "questions": [],
                "error": "No indexed documents found. Upload and index documents to generate document-grounded quiz questions."
            }

        instruction = QUIZ_TYPE_INSTRUCTIONS.get(quiz_type, QUIZ_TYPE_INSTRUCTIONS["mixed"])
        prompt = (
            f"DOCUMENT CONTEXT:\n{context}\n\n"
            "IMPORTANT: Generate questions ONLY from the above document context. "
            "Every question must be traceable to a specific document and page.\n\n"
            + instruction.format(topic=topic)
        )

        try:
            raw = llm_service.generate_completion(
                messages=[
                    {"role": "system", "content": TUTOR_SYSTEM_PROMPT},
                    {"role": "user", "content": prompt},
                ],
                response_format={"type": "json_object"},
                temperature=0.1,
                timeout=40.0
            )
            data = json.loads(raw)
            questions = data.get("questions", [])
            if not questions and isinstance(data, list):
                questions = data
        except Exception as e:
            logger.error(f"Quiz generation failed: {e}")
            questions = [{"type": "short", "question": f"Describe the main concepts of {topic} as covered in your documents."}]

        return {
            "topic": topic,
            "quiz_type": quiz_type,
            "questions": questions,
            "sources": self._extract_sources(chunks),
        }

    # ──────────────────────────────────────────────────────────────────────
    #  Ad-hoc Q&A
    # ──────────────────────────────────────────────────────────────────────
    def ask_question(self, workspace_id: str, question: str) -> Dict[str, Any]:
        chunks = self._retrieve_chunks_raw(question, workspace_id)
        context = self._retrieve_context(question, workspace_id)

        if "NO DOCUMENTS FOUND" in context:
            return {
                "answer": "⚠️ NO DOCUMENTS FOUND: Your workspace has no indexed documents on this topic. Please upload and index relevant PDFs first.",
                "sources": [],
            }

        prompt = (
            f"DOCUMENT CONTEXT:\n{context}\n\n"
            f"STUDENT QUESTION: {question}\n\n"
            "TASK: Answer the student's question using ONLY the provided document context.\n"
            "CRITICAL: If the document context does NOT contain the answer, you MUST reply EXACTLY with: "
            "'⚠️ This question cannot be answered using your uploaded documents. Please upload relevant material.'\n"
            "- Cite every fact with [Source: filename, Page N].\n"
            "- Include a ## Sources section at the end.\n"
        )
        
        content = llm_service.generate_completion(
            messages=[
                {"role": "system", "content": TUTOR_SYSTEM_PROMPT},
                {"role": "user", "content": prompt},
            ],
            temperature=0.2,
            timeout=40.0
        )
        return {
            "answer": content,
            "sources": self._extract_sources(chunks),
        }

    # ──────────────────────────────────────────────────────────────────────
    #  Answer Evaluation
    # ──────────────────────────────────────────────────────────────────────
    def evaluate_answer(self, workspace_id: str, question: str, user_answer: str) -> Dict[str, Any]:
        chunks = self._retrieve_chunks_raw(question, workspace_id)
        context = self._retrieve_context(question, workspace_id)

        prompt = (
            f"You are an AI Examiner. Evaluate the student's answer using ONLY the document context below as the ground truth.\n\n"
            f"DOCUMENT CONTEXT (ground truth):\n{context}\n\n"
            f"Question: {question}\n"
            f"Student's Answer: {user_answer}\n\n"
            f"Evaluate and return JSON with:\n"
            f"- score (0–10)\n"
            f"- out_of (10)\n"
            f"- accuracy_pct (0–100)\n"
            f"- estimated_marks (e.g. '8/10')\n"
            f"- feedback (2–4 sentences citing specific document pages where student was right/wrong)\n"
            f"- missing_points (array of strings — key points from the documents that the student missed, each with source citation)\n"
            f"- grade ('Excellent' | 'Good' | 'Average' | 'Needs Improvement')\n\n"
            f"Return ONLY valid JSON."
        )
        try:
            raw = llm_service.generate_completion(
                messages=[
                    {"role": "system", "content": TUTOR_SYSTEM_PROMPT},
                    {"role": "user", "content": prompt},
                ],
                response_format={"type": "json_object"},
                temperature=0.1,
                timeout=30.0
            )
            result = json.loads(raw)
        except Exception as e:
            logger.error(f"Evaluation parsing failed: {e}")
            result = {
                "score": 5, "out_of": 10, "accuracy_pct": 50,
                "estimated_marks": "5/10", "feedback": "Evaluation parsing failed.",
                "missing_points": [], "grade": "Average"
            }
        result["sources"] = self._extract_sources(chunks)
        return result

    # ──────────────────────────────────────────────────────────────────────
    #  Progress Tracking
    # ──────────────────────────────────────────────────────────────────────
    def update_progress(
        self, db: Session, user_id: str, workspace_id: str,
        topic: str, score: float, out_of: float
    ) -> StudentProgress:
        pct = score / out_of if out_of > 0 else 0
        record = db.query(StudentProgress).filter(
            StudentProgress.user_id == user_id,
            StudentProgress.workspace_id == workspace_id,
            StudentProgress.topic == topic
        ).first()

        now = datetime.now(timezone.utc)
        entry = {"score": score, "total": out_of, "date": now.isoformat()}

        if record:
            scores = list(record.quiz_scores or [])
            scores.append(entry)
            recent = scores[-5:]
            avg_pct = sum(s["score"] / s["total"] for s in recent if s["total"] > 0) / len(recent)
            record.confidence = round(avg_pct, 3)
            record.quiz_scores = scores
            record.revision_count = (record.revision_count or 0) + 1
            record.is_weak = avg_pct < 0.5
            record.is_strong = avg_pct >= 0.75
            record.last_studied_at = now
        else:
            record = StudentProgress(
                user_id=user_id,
                workspace_id=workspace_id,
                topic=topic,
                confidence=round(pct, 3),
                revision_count=1,
                quiz_scores=[entry],
                is_weak=pct < 0.5,
                is_strong=pct >= 0.75,
                last_studied_at=now,
            )
            db.add(record)

        db.commit()
        db.refresh(record)
        return record

    def get_progress(self, db: Session, user_id: str, workspace_id: str) -> Dict[str, Any]:
        records = db.query(StudentProgress).filter(
            StudentProgress.user_id == user_id,
            StudentProgress.workspace_id == workspace_id
        ).all()

        weak = [r for r in records if r.is_weak]
        strong = [r for r in records if r.is_strong]
        all_scores = []
        for r in records:
            all_scores.extend(r.quiz_scores or [])

        avg_score = 0.0
        if all_scores:
            avg_score = round(
                sum(s["score"] / s["total"] for s in all_scores if s.get("total", 0) > 0) / len(all_scores) * 100, 1
            )

        studied_dates = set()
        for r in records:
            if r.last_studied_at:
                studied_dates.add(
                    r.last_studied_at.date() if hasattr(r.last_studied_at, 'date') else r.last_studied_at
                )
        streak = len(studied_dates)

        def r_to_dict(r):
            return {
                "topic": r.topic,
                "confidence": r.confidence,
                "revision_count": r.revision_count,
                "quiz_scores": r.quiz_scores or [],
                "is_weak": r.is_weak,
                "is_strong": r.is_strong,
                "last_studied_at": r.last_studied_at.isoformat() if r.last_studied_at else None,
            }

        return {
            "topics": [r_to_dict(r) for r in records],
            "weak_topics": [r_to_dict(r) for r in weak],
            "strong_topics": [r_to_dict(r) for r in strong],
            "total_quizzes": len(all_scores),
            "avg_score_pct": avg_score,
            "topics_studied_count": len(records),
            "learning_streak": streak,
        }

    def get_recommendations(self, db: Session, user_id: str, workspace_id: str) -> List[str]:
        progress = self.get_progress(db, user_id, workspace_id)
        weak = [t["topic"] for t in progress["weak_topics"]]
        strong = [t["topic"] for t in progress["strong_topics"]]
        recs = []
        for t in weak:
            recs.append(f"📌 You should revise **{t}** — your confidence is below 50%.")
        for t in strong:
            recs.append(f"✅ You are strong in **{t}** — keep it up!")
        if not recs:
            recs.append("Start quizzes to get personalized recommendations!")
        return recs


tutor_service = TutorService()
