from fastapi import APIRouter, Depends, UploadFile, File
from fastapi.responses import JSONResponse
from app.core.firebase_auth import require_firebase_user
from app.retrieval.vectorstore import collection, get_embedding
from app.ingestion.loader import load_document
from app.ingestion.chunker import chunk_text
import os
import uuid

router = APIRouter()

UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "data", "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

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

@router.post("/api/documents/upload", dependencies=[Depends(require_firebase_user)])
async def upload_document(file: UploadFile = File(...)):
    """Upload and process a document for RAG."""
    # Validate file type
    if not file.filename.endswith(('.pdf', '.txt')):
        return JSONResponse(
            status_code=400,
            content={"error": "Only PDF and TXT files are supported"}
        )

    # Validate file size (5MB limit)
    max_size = 5 * 1024 * 1024
    content = await file.read()
    if len(content) > max_size:
        return JSONResponse(
            status_code=400,
            content={"error": "File size must be less than 5MB"}
        )

    # Save uploaded file
    file_id = str(uuid.uuid4())
    file_path = os.path.join(UPLOAD_DIR, f"{file_id}_{file.filename}")

    try:
        with open(file_path, "wb") as f:
            f.write(content)

        # Load and chunk the document
        text = load_document(file_path)
        chunks = chunk_text(text)

        # Generate embeddings for each chunk
        embeddings = [get_embedding(chunk) for chunk in chunks]

        # Create metadata for each chunk
        metadatas = [
            {
                "source": file_path,
                "filename": file.filename,
                "chunk_index": i,
                "total_chunks": len(chunks),
            }
            for i in range(len(chunks))
        ]

        # Store in vectorstore
        collection.add(
            documents=chunks,
            metadatas=metadatas,
            ids=[f"{file_id}_{i}" for i in range(len(chunks))],
            embeddings=embeddings,
        )
        print(f"Uploaded {len(chunks)} chunks from {file.filename} (ID: {file_id})")

        # Clean up temporary file
        os.remove(file_path)

        return {"document_id": file_id, "filename": file.filename, "chunks": len(chunks)}

    except Exception as e:
        # Clean up on error
        if os.path.exists(file_path):
            os.remove(file_path)
        return JSONResponse(
            status_code=500,
            content={"error": f"Failed to process document: {str(e)}"}
        )
