import random
from typing import List
from openai import OpenAI
from app.core.config import settings
from app.core.logging import logger

class EmbeddingService:
    def __init__(self):
        self.api_key = settings.OPENAI_API_KEY
        self.client = None
        self.is_mock = True
        
        if self.api_key and self.api_key.startswith("sk-"):
            try:
                self.client = OpenAI(api_key=self.api_key)
                self.is_mock = False
                logger.info("OpenAI Embedding client successfully initialized.")
            except Exception as e:
                logger.error(f"Failed to initialize OpenAI client: {e}. Falling back to mock embeddings.")
        else:
            logger.info("No valid OpenAI API key detected. EmbeddingService running in mock mode.")

    def get_embeddings(self, texts: List[str], model: str = "text-embedding-3-small") -> List[List[float]]:
        """Generates embeddings for a list of texts.
        
        Optimized by batching text elements.
        """
        if not texts:
            return []

        if self.is_mock:
            import hashlib
            mock_embeddings = []
            for text in texts:
                vec = [0.0] * 1536
                words = text.lower().replace('.', ' ').replace(',', ' ').split()
                for word in words:
                    idx = int(hashlib.md5(word.encode()).hexdigest(), 16) % 1536
                    vec[idx] += 1.0
                
                norm = sum(x**2 for x in vec) ** 0.5
                if norm > 0:
                    vec = [x / norm for x in vec]
                else:
                    vec[0] = 1.0
                mock_embeddings.append(vec)
            return mock_embeddings

        try:
            # Process in batches to handle large documents up to 500 pages (OpenAI max input items is 2048)
            batch_size = 100
            embeddings = []
            
            for i in range(0, len(texts), batch_size):
                batch = texts[i : i + batch_size]
                response = self.client.embeddings.create(input=batch, model=model)
                embeddings.extend([data.embedding for data in response.data])
                
            return embeddings
        except Exception as e:
            logger.exception(f"Error calling OpenAI Embeddings API: {e}")
            raise e

embedding_service = EmbeddingService()
