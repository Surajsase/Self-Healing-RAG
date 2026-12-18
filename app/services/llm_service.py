import os
from typing import List, Dict, Any, Optional
from openai import OpenAI
from app.core.config import settings
from app.core.logging import logger

class LLMService:
    def __init__(self):
        # We will use Groq API via the OpenAI client
        self.groq_api_key = settings.GROQ_API_KEY
        self.client = None
        self.default_model = "llama-3.3-70b-versatile"
        self.is_mock = True

        if self.groq_api_key and self.groq_api_key.startswith("gsk_"):
            try:
                self.client = OpenAI(
                    api_key=self.groq_api_key,
                    base_url="https://api.groq.com/openai/v1"
                )
                self.is_mock = False
                logger.info("Groq LLM client successfully initialized.")
            except Exception as e:
                logger.error(f"Failed to initialize Groq client: {e}. Falling back to mock LLM.")
        else:
            logger.warning("No valid GROQ_API_KEY detected. LLMService running in mock mode.")

    def generate_completion(self, messages: List[Dict[str, str]], model: Optional[str] = None, temperature: float = 0.2, response_format: Optional[Dict[str, str]] = None, timeout: float = 15.0) -> str:
        if self.is_mock:
            raise ValueError("LLMService is running in mock mode without a valid API key.")
        
        try:
            kwargs = {
                "model": model or self.default_model,
                "messages": messages,
                "temperature": temperature,
                "timeout": timeout
            }
            if response_format:
                kwargs["response_format"] = response_format

            response = self.client.chat.completions.create(**kwargs)
            return response.choices[0].message.content.strip()
        except Exception as e:
            logger.error(f"LLM Generation error: {e}")
            raise e

llm_service = LLMService()
