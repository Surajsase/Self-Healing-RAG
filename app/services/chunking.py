from typing import List

class ChunkingService:
    @staticmethod
    def chunk_text(text: str, chunk_size: int = 1000, overlap: int = 200) -> List[str]:
        """Splits a string of text into chunks of specified size and overlap.
        
        Optimized for execution speed and low memory allocations.
        """
        chunks = []
        if not text:
            return chunks

        # Edge case check
        if chunk_size <= 0:
            raise ValueError("Chunk size must be greater than zero.")
        if overlap >= chunk_size:
            raise ValueError("Overlap must be strictly smaller than chunk size.")
        if overlap < 0:
            raise ValueError("Overlap cannot be negative.")

        step = chunk_size - overlap
        text_len = len(text)
        
        start = 0
        while start < text_len:
            end = min(start + chunk_size, text_len)
            chunks.append(text[start:end])
            if end == text_len:
                break
            start += step
            
        return chunks
