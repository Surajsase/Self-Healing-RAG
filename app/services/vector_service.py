import chromadb
from typing import List, Dict, Any
from app.core.config import settings
from app.core.logging import logger
from app.services.embedding_service import embedding_service

class VectorService:
    def __init__(self):
        try:
            self.client = chromadb.PersistentClient(path=settings.CHROMA_DB_PATH)
            logger.info(f"ChromaDB persistent client initialized at {settings.CHROMA_DB_PATH}")
        except Exception as e:
            logger.error(f"Error initializing ChromaDB: {e}")
            raise e

    def get_or_create_collection(self, workspace_id: str):
        # Collections in Chroma must start with a letter and be alphanumeric, between 3 and 63 chars long.
        # UUID fits this if formatting is adapted. We prefix with 'workspace_'
        collection_name = f"workspace_{workspace_id.replace('-', '_')}"
        return self.client.get_or_create_collection(name=collection_name)

    def index_chunks(
        self,
        workspace_id: str,
        filename: str,
        chunks: List[Dict[str, Any]]
    ):
        """Indexes a list of chunks in the ChromaDB collection for the workspace.
        
        Chunks input: list of dicts containing 'chunk_id', 'page_number', 'chunk_text'.
        """
        if not chunks:
            return

        collection = self.get_or_create_collection(workspace_id)
        
        ids = []
        documents = []
        metadatas = []
        
        for chunk in chunks:
            ids.append(chunk["chunk_id"])
            documents.append(chunk["chunk_text"])
            metadatas.append({
                "workspace_id": workspace_id,
                "filename": filename,
                "page_number": chunk["page_number"] or 0,
                "chunk_id": chunk["chunk_id"]
            })

        # Generate embeddings
        embeddings = embedding_service.get_embeddings(documents)

        # Batch upsert to ChromaDB
        batch_size = 200
        for i in range(0, len(ids), batch_size):
            collection.upsert(
                ids=ids[i : i + batch_size],
                embeddings=embeddings[i : i + batch_size],
                metadatas=metadatas[i : i + batch_size],
                documents=documents[i : i + batch_size]
            )
        
        logger.info(f"Successfully indexed {len(ids)} chunks in collection {collection.name}")

    def search_workspace(
        self,
        workspace_id: str,
        query: str,
        limit: int = 5
    ) -> List[Dict[str, Any]]:
        """Performs semantic search across the collection for the given workspace."""
        collection = self.get_or_create_collection(workspace_id)
        
        if collection.count() == 0:
            return []
        
        # Generate query embedding
        query_embeddings = embedding_service.get_embeddings([query])
        if not query_embeddings:
            return []

        results = collection.query(
            query_embeddings=query_embeddings,
            n_results=limit
        )

        formatted_results = []
        if results and results["ids"] and len(results["ids"][0]) > 0:
            for idx in range(len(results["ids"][0])):
                formatted_results.append({
                    "chunk_id": results["ids"][0][idx],
                    "chunk_text": results["documents"][0][idx],
                    "metadata": results["metadatas"][0][idx],
                    "distance": results["distances"][0][idx] if "distances" in results else None
                })
                
        return formatted_results

    def delete_workspace_collection(self, workspace_id: str):
        collection_name = f"workspace_{workspace_id.replace('-', '_')}"
        try:
            self.client.delete_collection(name=collection_name)
            logger.info(f"Deleted vector collection: {collection_name}")
        except Exception:
            # Collection might not exist
            pass

vector_service = VectorService()
