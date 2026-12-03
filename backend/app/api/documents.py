from fastapi import APIRouter, Depends

from app.core.firebase_auth import require_firebase_user
from app.retrieval.vectorstore import collection

router = APIRouter()


@router.get("/api/documents", dependencies=[Depends(require_firebase_user)])
def list_documents():
    stored_documents = collection.get(include=["metadatas"])
    chunks_by_source: dict[str, int] = {}

    for metadata in stored_documents.get("metadatas") or []:
        if not metadata:
            continue
        source = metadata.get("source")
        if source:
            chunks_by_source[source] = chunks_by_source.get(source, 0) + 1

    documents = [
        {
            "id": source,
            "filename": source.replace("\\", "/").rsplit("/", 1)[-1],
            "collection": collection.name,
            "chunks": chunk_count,
        }
        for source, chunk_count in sorted(chunks_by_source.items())
    ]
    return {"documents": documents}
