import json
import logging
from typing import List, Dict, Any, Optional
from app.services.llm_service import llm_service
from app.services.vector_service import vector_service

logger = logging.getLogger("rag_platform")

class StudyService:
    def __init__(self):
        pass

    def _retrieve_context(self, query: str, workspace_id: str, limit: int = 10) -> str:
        """Retrieves and formats chunks from the vector store."""
        chunks = vector_service.search_workspace(workspace_id, query, limit=limit)
        context_text = ""
        for idx, chunk in enumerate(chunks):
            meta = chunk.get("metadata", {})
            filename = meta.get("filename", "unknown")
            page = meta.get("page_number", 1)
            context_text += f"\n[Source: {filename}, Page {page}]\n{chunk.get('chunk_text', '')}\n"
        return context_text

    def _extract_sources(self, query: str, workspace_id: str, limit: int = 10) -> List[Dict[str, Any]]:
        chunks = vector_service.search_workspace(workspace_id, query, limit=limit)
        sources = []
        for c in chunks:
            meta = c.get("metadata", {})
            sources.append({"filename": meta.get("filename"), "page_number": meta.get("page_number")})
        # Basic deduplication of sources
        unique_sources = []
        seen = set()
        for s in sources:
            key = f"{s['filename']}_{s['page_number']}"
            if key not in seen:
                seen.add(key)
                unique_sources.append(s)
        return unique_sources

    def generate_concept_learning(self, workspace_id: str, query: str) -> Dict[str, Any]:
        context = self._retrieve_context(query, workspace_id, limit=5)
        prompt = (
            f"You are an AI Study Tutor. First, analyze the intent of the query: '{query}' (e.g. 'high-level overview', 'exam prep', 'deep dive comparison').\n"
            f"Use ONLY the following context to generate your explanation. Include examples and cite sources using [Source: filename, Page X].\n"
            f"INSTRUCTIONS:\n"
            f"1. Do NOT use a rigid template. Adapt your headings, depth, and bullet points strictly to the intent of the query.\n"
            f"2. Do NOT include generic sections (like 'Evaluation', 'Pros/Cons') unless relevant.\n"
            f"3. **PROACTIVE DIAGRAM**: If explaining a structural concept, workflow, or architecture, automatically include a '## Diagram' section with a valid ````mermaid```` code block.\n\n"
            f"Context Data:\n{context}"
        )
        report = llm_service.generate_completion(messages=[{"role": "user", "content": prompt}])
        return {"report": report, "sources": self._extract_sources(query, workspace_id, limit=5), "confidence": 95}

    def generate_exam_notes(self, workspace_id: str, query: str) -> Dict[str, Any]:
        context = self._retrieve_context(query, workspace_id, limit=8)
        prompt = (
            f"You are an AI Exam Preparation Assistant. The user wants exam-oriented notes for: '{query}'.\n"
            f"Analyze the specific nuance of the query to determine if they need a 5-mark short note, a 10-mark essay structure, or comparative points.\n"
            f"INSTRUCTIONS:\n"
            f"1. Generate dynamic headings relevant ONLY to the topic.\n"
            f"2. Do NOT include generic points unprompted.\n"
            f"3. **PROACTIVE DIAGRAM**: If the exam topic is better explained visually (like a system architecture), automatically generate a ````mermaid```` diagram block.\n"
            f"Use ONLY the following context. Highlight important points and definitions.\n\n"
            f"Context Data:\n{context}"
        )
        report = llm_service.generate_completion(messages=[{"role": "user", "content": prompt}])
        return {"report": report, "sources": self._extract_sources(query, workspace_id, limit=8), "confidence": 92}

    def generate_revision_notes(self, workspace_id: str, unit_query: str) -> Dict[str, Any]:
        context = self._retrieve_context(unit_query, workspace_id, limit=10)
        prompt = (
            f"You are an AI Study Tutor. Create last-minute revision notes for: '{unit_query}'.\n"
            f"Use ONLY the provided context. Summarize important concepts, list any formulas or key definitions, and structure it for quick skimming.\n\n"
            f"Context Data:\n{context}"
        )
        report = llm_service.generate_completion(messages=[{"role": "user", "content": prompt}])
        return {"report": report, "sources": self._extract_sources(unit_query, workspace_id, limit=10), "confidence": 90}

    def generate_questions(self, workspace_id: str, topic: str) -> Dict[str, Any]:
        context = self._retrieve_context(topic, workspace_id, limit=8)
        prompt = (
            f"You are an examiner. Based strictly on the following context about '{topic}', generate a question bank containing:\n"
            f"- Three 2-mark short questions\n"
            f"- Two 5-mark descriptive questions\n"
            f"- One 10-mark essay question\n"
            f"- Three Multiple Choice Questions (MCQs) with the correct answer indicated.\n"
            f"- Two Viva/Oral questions.\n\n"
            f"Context Data:\n{context}"
        )
        report = llm_service.generate_completion(messages=[{"role": "user", "content": prompt}])
        return {"report": report, "sources": self._extract_sources(topic, workspace_id, limit=8), "confidence": 94}

    def evaluate_answer(self, workspace_id: str, question: str, user_answer: str) -> Dict[str, Any]:
        context = self._retrieve_context(question, workspace_id, limit=5)
        prompt = (
            f"You are an AI Grader evaluating a student's answer.\n"
            f"Question: {question}\n"
            f"Student Answer: {user_answer}\n\n"
            f"Ground Truth Context:\n{context}\n\n"
            f"Evaluate the student's answer based on the context. Provide:\n"
            f"1. A score out of 10.\n"
            f"2. Feedback on accuracy and coverage.\n"
            f"3. A list of missing points (if any).\n"
            f"Return the evaluation strictly in JSON format: {{\"score\": 8.5, \"feedback\": \"Good...\", \"missing\": [\"Point 1\"]}}"
        )
        try:
            resp = llm_service.generate_completion(messages=[{"role": "user", "content": prompt}], response_format={"type": "json_object"})
            data = json.loads(resp)
        except Exception as e:
            logger.error(f"Failed to parse evaluation JSON: {e}")
            data = {"score": 5, "feedback": "Evaluation parsing failed.", "missing": []}
            
        return {"evaluation": data, "sources": self._extract_sources(question, workspace_id, limit=5), "confidence": 88}

    def generate_flashcards(self, workspace_id: str, topic: str) -> List[Dict[str, str]]:
        context = self._retrieve_context(topic, workspace_id, limit=6)
        prompt = (
            f"Create 5 study flashcards based on the following context about '{topic}'.\n"
            f"Context:\n{context}\n\n"
            f"Output strictly as a JSON array of objects, where each object has 'question' and 'answer' keys. Example: [{{\"question\": \"...\", \"answer\": \"...\"}}]"
        )
        try:
            resp = llm_service.generate_completion(messages=[{"role": "user", "content": prompt}], response_format={"type": "json_object"})
            data = json.loads(resp)
            if isinstance(data, dict) and "flashcards" in data:
                return data["flashcards"]
            if isinstance(data, list):
                return data
            if isinstance(data, dict):
                return list(data.values())[0]
            return []
        except Exception as e:
            logger.error(f"Failed to generate flashcards: {e}")
            return []

    def generate_mock_test(self, workspace_id: str, topic: str) -> Dict[str, Any]:
        context = self._retrieve_context(topic, workspace_id, limit=8)
        prompt = (
            f"You are creating a formal Mock Test for a student on the topic: '{topic}'.\n"
            f"Context Data:\n{context}\n\n"
            f"Generate 5 high-quality questions (mix of short and descriptive) based ONLY on the context.\n"
            f"Return strictly as a JSON array of strings containing the questions."
        )
        try:
            resp = llm_service.generate_completion(messages=[{"role": "user", "content": prompt}], response_format={"type": "json_object"})
            data = json.loads(resp)
            questions = []
            if isinstance(data, list):
                questions = data
            elif isinstance(data, dict) and "questions" in data:
                questions = data["questions"]
            elif isinstance(data, dict):
                questions = list(data.values())[0]
        except Exception as e:
            logger.error(f"Failed to parse mock test JSON: {e}")
            questions = [f"What are the main concepts of {topic}?"]
            
        return {
            "topic": topic,
            "questions": questions
        }

    def analyze_previous_papers(self, workspace_id: str) -> str:
        # Note: This is an approximation. A real implementation would filter by "previous year paper" doc tags.
        context = self._retrieve_context("previous year question paper examination", workspace_id, limit=15)
        prompt = (
            f"Analyze the following extracted text from previous year question papers.\n"
            f"Context Data:\n{context}\n\n"
            f"Extract all questions, detect recurring topics, and generate a frequency analysis.\n"
            f"Output a summary like:\n"
            f"Most Asked Topics:\n1. Topic A (X times)\n2. Topic B (Y times)"
        )
        return llm_service.generate_completion(messages=[{"role": "user", "content": prompt}])

    def map_syllabus(self, workspace_id: str, syllabus_text: str = "syllabus") -> str:
        context = self._retrieve_context(syllabus_text, workspace_id, limit=15)
        prompt = (
            f"You are a Study Planner. Based on the following extracted text from syllabus and documents:\n"
            f"Context Data:\n{context}\n\n"
            f"Extract units and topics. Map these topics to the documents and pages mentioned in the context.\n"
            f"Output a study plan structure like:\n"
            f"Unit 1: [Topics] -> Reference: [File, Pages]\n"
            f"Unit 2: ..."
        )
        return llm_service.generate_completion(messages=[{"role": "user", "content": prompt}])

study_service = StudyService()
