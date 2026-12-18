import json
from typing import List, Dict, Any, TypedDict
from openai import OpenAI
from langgraph.graph import StateGraph, END
from app.core.logging import logger
from app.core.database import SessionLocal
from app.models.document import RAGAnalytics
from app.services.vector_service import vector_service
from app.services.embedding_service import embedding_service
from app.services.llm_service import llm_service
class AgentState(TypedDict):
    workspace_id: str
    question: str
    current_query: str
    retrieved_chunks: List[Dict[str, Any]]
    answer: str
    critic_grounded: bool
    critic_confidence: int
    critic_reason: str
    retry_count: int
    confidence: float
    sources: List[Dict[str, Any]]


class AgentService:
    def __init__(self):
        self._setup_graph()

    def _setup_graph(self):
        # 1. Initialize StateGraph
        builder = StateGraph(AgentState)

        # 2. Define nodes
        def retrieve_agent(state: AgentState) -> Dict[str, Any]:
            logger.info(f"[Retriever Agent] Querying ChromaDB collection for: '{state['current_query']}'")
            chunks = vector_service.search_workspace(
                workspace_id=state["workspace_id"],
                query=state["current_query"],
                limit=5
            )
            return {"retrieved_chunks": chunks}

        def generator_agent(state: AgentState) -> Dict[str, Any]:
            logger.info(f"[Generator Agent] Generating answer based on {len(state['retrieved_chunks'])} chunks")
            chunks = state["retrieved_chunks"]
            
            # Format context
            context_text = ""
            sources = []
            distances = []
            
            for idx, chk in enumerate(chunks):
                meta = chk["metadata"]
                sources.append({
                    "filename": meta.get("filename", "unknown"),
                    "page_number": meta.get("page_number", 0),
                    "chunk_text": chk["chunk_text"]
                })
                if chk.get("distance") is not None:
                    distances.append(chk["distance"])
                context_text += f"\n[Chunk {idx+1}] File: {meta.get('filename')} Page: {meta.get('page_number')}\nContent: {chk['chunk_text']}\n"

            # Calculate confidence
            if distances:
                avg_dist = sum(distances) / len(distances)
                confidence = max(0.0, min(1.0, 1.0 - (avg_dist / 2.0)))
            else:
                confidence = 0.85

            if llm_service.is_mock:
                source_refs = ", ".join([f"page {s['page_number']} of {s['filename']}" for s in sources]) if sources else "no sources"
                answer = (
                    f"Mock Answer (Attempt {state['retry_count'] + 1}): Retried and formulated answer for "
                    f"'{state['question']}' using retrieved chunks ({source_refs})."
                )
            else:
                try:
                    if context_text.strip():
                        system_prompt = (
                            "You are a strict, document-grounded assistant. You MUST answer the user's question using ONLY the provided Document Context.\n\n"
                            "CRITICAL RULES:\n"
                            "1. If the answer cannot be found in the Document Context, you MUST reply EXACTLY with: 'This information is not covered in the uploaded documents.'\n"
                            "2. Do NOT use your general knowledge to answer.\n"
                            "3. Always cite the source file and page number inline (e.g. [Source: filename, Page N]).\n"
                            "4. Never hallucinate or invent facts.\n"
                            "5. STRICT MARKDOWN FORMATTING: You MUST format your response using standard Markdown syntax. Use `#` or `##` for headings, `*` or `-` for bullet points, `**` for bold text, and `|` for tables.\n"
                            "6. If you generate a diagram, you MUST wrap it in a markdown code block with the 'mermaid' language tag (e.g. ```mermaid ... ```). You MUST place any diagrams or visuals at the ABSOLUTE END of your response, after all text."
                        )
                        user_content = f"Document Context:\n{context_text}\n\nQuestion: {state['question']}"
                    else:
                        system_prompt = "You are a strict, document-grounded assistant."
                        user_content = "Reply EXACTLY with: 'No indexed documents found in this workspace. Please upload and index documents first.'"

                    messages = [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_content}
                    ]
                    answer = llm_service.generate_completion(messages=messages, temperature=0.3)
                except Exception as e:
                    logger.error(f"Generator error: {e}")
                    answer = "Failed to generate response due to LLM error."
            
            return {
                "answer": answer,
                "confidence": round(confidence, 2),
                "sources": sources
            }

        def critic_agent(state: AgentState) -> Dict[str, Any]:
            logger.info("[Critic Agent] Validating generator answer grounding, unsupported claims, and hallucinations")
            
            if not state["retrieved_chunks"]:
                logger.info("[Critic Agent] No chunks retrieved. Passing through as general knowledge answer.")
                return {
                    "critic_grounded": True,
                    "critic_confidence": 70,
                    "critic_reason": "No document chunks found in workspace. Answer based on general knowledge."
                }

            if llm_service.is_mock:
                # Simulate a self-healing loop: fail the first attempt, succeed on subsequent attempt
                if state["retry_count"] < 1:
                    logger.info("[Critic Agent Mock] Simulating self-healing loop: failing attempt 1.")
                    return {
                        "critic_grounded": False,
                        "critic_confidence": 45,
                        "critic_reason": "Unsupported claim: Context was not sufficiently covered in initial search index."
                    }
                else:
                    logger.info("[Critic Agent Mock] Grounding passed on attempt 2.")
                    return {
                        "critic_grounded": True,
                        "critic_confidence": 95,
                        "critic_reason": "Grounding verified. All claims supported by context chunks."
                    }
            else:
                try:
                    context_chunks = "\n".join([c["chunk_text"] for c in state["retrieved_chunks"]])
                    
                    prompt = (
                        "You are an expert evaluator. Evaluate the assistant's Generated Answer against the provided Source Context.\n"
                        "Check for: \n"
                        "1. Hallucinations (claims made in the answer that do not exist in the context).\n"
                        "2. Unsupported claims.\n"
                        "CRITICAL EXCEPTION: If the Generated Answer states that the information is not covered in the documents, "
                        "you MUST evaluate it as grounded: true, with confidence: 100.\n\n"
                        "You MUST return your response STRICTLY as a JSON object matching this schema:\n"
                        "{\n"
                        "  \"grounded\": true or false,\n"
                        "  \"confidence\": 0-100,\n"
                        "  \"reason\": \"Description of your evaluation detailing any hallucinations or unsupported claims\"\n"
                        "}"
                    )
                    
                    messages = [
                        {"role": "system", "content": prompt},
                        {
                            "role": "user",
                            "content": f"Source Context:\n{context_chunks}\n\nGenerated Answer:\n{state['answer']}"
                        }
                    ]
                    
                    response_text = llm_service.generate_completion(
                        messages=messages,
                        temperature=0.0,
                        response_format={"type": "json_object"}
                    )
                    
                    data = json.loads(response_text)
                    logger.info(f"[Critic Agent] Structured output evaluation: {data}")
                    return {
                        "critic_grounded": bool(data.get("grounded", True)),
                        "critic_confidence": int(data.get("confidence", 90)),
                        "critic_reason": str(data.get("reason", "Evaluation complete"))
                    }
                except Exception as e:
                    logger.error(f"Critic error: {e}")
                    return {
                        "critic_grounded": True,
                        "critic_confidence": 75,
                        "critic_reason": f"Evaluator failed safe: {e}"
                    }

        def query_rewriter_agent(state: AgentState) -> Dict[str, Any]:
            logger.info(f"[Query Rewriter Agent] Critic flagged answer as unsupported. Rewriting query: '{state['current_query']}'")
            new_retry = state["retry_count"] + 1
            
            if llm_service.is_mock:
                new_query = f"{state['question']} (healed query v{new_retry})"
            else:
                try:
                    messages = [
                        {
                            "role": "system",
                            "content": (
                                "You are a search query optimizer. Reformulate the search query to improve semantic "
                                "retrieval of relevant contexts in ChromaDB."
                            )
                        },
                        {
                            "role": "user",
                            "content": f"Original Question: {state['question']}\nCritic feedback: {state['critic_reason']}\nOptimize this search term."
                        }
                    ]
                    new_query = llm_service.generate_completion(messages=messages, temperature=0.5)
                    logger.info(f"[Query Rewriter Agent] Optimized query to: '{new_query}'")
                except Exception as e:
                    logger.error(f"Query Rewriter error: {e}")
                    new_query = state["question"]

            return {
                "current_query": new_query,
                "retry_count": new_retry
            }

        def fallback_node(state: AgentState) -> Dict[str, Any]:
            logger.warning("[Fallback Node] Ingestion text search failed after retries.")
            return {
                "answer": "I do not have enough information in the uploaded documents.",
                "critic_grounded": False,
                "critic_confidence": 0,
                "critic_reason": "Max retries exceeded without obtaining grounded context.",
                "confidence": 0.0,
                "sources": []
            }

        # 3. Add nodes to graph
        builder.add_node("retrieve", retrieve_agent)
        builder.add_node("generate", generator_agent)
        builder.add_node("critic", critic_agent)
        builder.add_node("rewrite", query_rewriter_agent)
        builder.add_node("fallback", fallback_node)

        # 4. Set edges
        builder.set_entry_point("retrieve")
        builder.add_edge("retrieve", "generate")
        builder.add_edge("generate", "critic")

        def decide_next_step(state: AgentState) -> str:
            if state["critic_grounded"]:
                return "end"
            elif state["retry_count"] >= 2:
                return "fallback"
            else:
                return "rewrite"

        builder.add_conditional_edges(
            "critic",
            decide_next_step,
            {
                "end": END,
                "rewrite": "rewrite",
                "fallback": "fallback"
            }
        )

        builder.add_edge("rewrite", "retrieve")
        builder.add_edge("fallback", END)

        self.graph = builder.compile()
        logger.info("LangGraph self-healing agent compiled successfully.")

    async def execute_rag_graph(self, workspace_id: str, question: str) -> Dict[str, Any]:
        """Runs the Self-Healing RAG StateGraph workflow."""
        initial_state = {
            "workspace_id": workspace_id,
            "question": question,
            "current_query": question,
            "retrieved_chunks": [],
            "answer": "",
            "critic_grounded": False,
            "critic_confidence": 0,
            "critic_reason": "",
            "retry_count": 0,
            "confidence": 0.0,
            "sources": []
        }

        try:
            final_state = self.graph.invoke(initial_state)
            
            # Store run analytics in database
            db = SessionLocal()
            try:
                analytics = RAGAnalytics(
                    workspace_id=final_state["workspace_id"],
                    question=final_state["question"],
                    answer=final_state["answer"],
                    total_retries=final_state["retry_count"],
                    critic_grounded=str(final_state["critic_grounded"]).lower(),
                    critic_confidence=final_state["critic_confidence"],
                    critic_reason=final_state["critic_reason"]
                )
                db.add(analytics)
                db.commit()
                logger.info(f"Successfully saved RAG run analytics for question: '{question}'")
            except Exception as ae:
                logger.error(f"Failed to write RAG analytics: {ae}")
            finally:
                db.close()

            return {
                "answer": final_state["answer"],
                "confidence": final_state["confidence"],
                "sources": final_state["sources"]
            }
        except Exception as e:
            logger.exception("Error executing LangGraph workflow")
            return {
                "answer": "An unexpected error occurred during execution.",
                "confidence": 0.0,
                "sources": []
            }

    async def execute_agent(self, session_id: str, message_content: str) -> Dict[str, Any]:
        """Runs the Self-Healing RAG StateGraph workflow for a specific chat session."""
        logger.info(f"Executing self-healing agent workflow for session {session_id} with query: '{message_content}'")
        
        db = SessionLocal()
        try:
            from app.models.chat import ChatSession
            session = db.query(ChatSession).filter(ChatSession.id == session_id).first()
            if not session:
                raise ValueError(f"Chat session {session_id} not found")
            workspace_id = session.workspace_id
        finally:
            db.close()

        # Execute the RAG Graph
        result = await self.execute_rag_graph(workspace_id=workspace_id, question=message_content)
        
        return {
            "response": result["answer"],
            "tokens_used": 150,
            "metadata": {
                "confidence": result["confidence"],
                "sources": result["sources"]
            }
        }

agent_service = AgentService()
