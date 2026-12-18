import os
import math
import threading
from typing import Generator, Tuple, List
from sqlalchemy.orm import Session
from app.core.logging import logger
from app.models.document import Document, Chunk
from app.services.chunking import ChunkingService

# Safe imports for file formats
try:
    import pypdf
except ImportError:
    pypdf = None

try:
    import docx
except ImportError:
    docx = None

try:
    import pptx
except ImportError:
    pptx = None

try:
    import openpyxl
except ImportError:
    openpyxl = None


def extract_pdf_pages(file_path: str, pdf_password: str = None) -> Generator[Tuple[int, str], None, None]:
    if not pypdf:
        raise ImportError("pypdf is not installed")
    
    with open(file_path, "rb") as f:
        reader = pypdf.PdfReader(f)

        # Handle encrypted PDFs
        if reader.is_encrypted:
            if not pdf_password:
                raise ValueError(
                    "This PDF is password-protected. Please provide the document password when uploading."
                )
            result = reader.decrypt(pdf_password)
            if result == 0:
                raise ValueError(
                    "Incorrect PDF password. The document could not be decrypted."
                )

        total_pages = len(reader.pages)
        if total_pages > 500:
            raise ValueError(f"Document exceeds the maximum limit of 500 pages (has {total_pages} pages)")
        
        for idx, page in enumerate(reader.pages):
            text = page.extract_text() or ""
            yield idx + 1, text


def extract_docx_pages(file_path: str) -> Generator[Tuple[int, str], None, None]:
    if not docx:
        raise ImportError("python-docx is not installed")
    
    doc = docx.Document(file_path)
    # Estimate content splitting (roughly 20 paragraphs per page)
    current_page = 1
    page_text = []
    
    for idx, p in enumerate(doc.paragraphs):
        if p.text.strip():
            page_text.append(p.text)
        if len(page_text) >= 20:
            yield current_page, "\n".join(page_text)
            current_page += 1
            page_text = []
            
    if page_text:
        yield current_page, "\n".join(page_text)


def extract_pptx_slides(file_path: str) -> Generator[Tuple[int, str], None, None]:
    if not pptx:
        raise ImportError("python-pptx is not installed")
    
    prs = pptx.Presentation(file_path)
    total_slides = len(prs.slides)
    if total_slides > 500:
        raise ValueError(f"Document exceeds the maximum limit of 500 pages/slides (has {total_slides} slides)")

    for idx, slide in enumerate(prs.slides):
        text_runs = []
        for shape in slide.shapes:
            if hasattr(shape, "text") and shape.text.strip():
                text_runs.append(shape.text)
        yield idx + 1, "\n".join(text_runs)


def extract_xlsx_sheets(file_path: str) -> Generator[Tuple[int, str], None, None]:
    if not openpyxl:
        raise ImportError("openpyxl is not installed")
    
    wb = openpyxl.load_workbook(file_path, data_only=True, read_only=True)
    for idx, sheet_name in enumerate(wb.sheetnames):
        sheet = wb[sheet_name]
        rows_text = []
        # Convert sheet rows into JSON-like or CSV-like text
        for row in sheet.iter_rows(values_only=True):
            filtered_row = [str(cell) if cell is not None else "" for cell in row]
            if any(filtered_row):
                rows_text.append(",".join(filtered_row))
        yield idx + 1, f"Sheet: {sheet_name}\n" + "\n".join(rows_text)


def extract_csv_pages(file_path: str) -> Generator[Tuple[int, str], None, None]:
    # Stream rows from CSV and group into virtual pages (e.g. 50 lines per page)
    current_page = 1
    lines = []
    with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
        for line in f:
            if line.strip():
                lines.append(line.strip())
            if len(lines) >= 50:
                yield current_page, "\n".join(lines)
                current_page += 1
                lines = []
                
    if lines:
        yield current_page, "\n".join(lines)


def extract_txt_pages(file_path: str) -> Generator[Tuple[int, str], None, None]:
    # Read text in virtual pages of 3000 characters
    current_page = 1
    char_limit = 3000
    with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
        while True:
            chunk = f.read(char_limit)
            if not chunk:
                break
            yield current_page, chunk
            current_page += 1


async def process_document_background(db: Session, document_id: str, pdf_password: str = None):
    logger.info(f"Starting background processing for document: {document_id}")
    
    # Retrieve document from database
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        logger.error(f"Document {document_id} not found in DB.")
        return

    try:
        file_path = doc.storage_path
        if not os.path.exists(file_path):
            raise FileNotFoundError(f"File not found on storage path: {file_path}")

        ext = os.path.splitext(doc.filename)[1].lower()
        pages_generator = None

        if ext == ".pdf":
            pages_generator = extract_pdf_pages(file_path, pdf_password=pdf_password)
        elif ext in [".docx", ".doc"]:
            pages_generator = extract_docx_pages(file_path)
        elif ext in [".pptx", ".ppt"]:
            pages_generator = extract_pptx_slides(file_path)
        elif ext in [".xlsx", ".xls"]:
            pages_generator = extract_xlsx_sheets(file_path)
        elif ext == ".csv":
            pages_generator = extract_csv_pages(file_path)
        elif ext in [".txt", ".md"]:
            pages_generator = extract_txt_pages(file_path)
        else:
            raise ValueError(f"Unsupported file format: {ext}")

        # Extract and chunk page-by-page
        chunks_to_create = []
        total_pages = 0

        for page_num, text in pages_generator:
            total_pages = max(total_pages, page_num)
            
            # Check 500-page limit safety
            if total_pages > 500:
                raise ValueError(f"Document exceeds maximum limit of 500 pages.")

            # Chunk the page text (1000 characters, 200 overlap)
            text_chunks = ChunkingService.chunk_text(text, chunk_size=1000, overlap=200)
            
            for chunk_text in text_chunks:
                # Strip invalid surrogate characters that cause SQLite UnicodeEncodeError
                clean_chunk = chunk_text.encode('utf-8', 'replace').decode('utf-8')
                chunks_to_create.append(
                    Chunk(
                        document_id=document_id,
                        page_number=page_num,
                        chunk_text=clean_chunk
                    )
                )

        # Batch-save chunks to database to optimize execution speed for up to 500 pages
        if chunks_to_create:
            db.bulk_save_objects(chunks_to_create)
            logger.info(f"Saved {len(chunks_to_create)} chunks for document {document_id}")

        # Update document metadata
        doc.pages = total_pages
        doc.status = "completed"
        db.commit() # Commit chunks so ChapterService can query them
        logger.info(f"Successfully processed document {document_id}. Total pages: {total_pages}")

        # Run Chapter Summary extraction in a separate background thread
        # so this function returns immediately and the upload response is not delayed.
        from app.services.chapter_service import chapter_service
        from app.core.database import SessionLocal

        def _run_chapters():
            chapter_db = SessionLocal()
            try:
                logger.info(f"[ChapterThread] Starting chapter extraction for {document_id}")
                chapter_service.process_document(chapter_db, document_id)
                logger.info(f"[ChapterThread] Completed chapter extraction for {document_id}")
            except Exception as ce:
                logger.error(f"[ChapterThread] Failed chapter extraction for {document_id}: {ce}")
            finally:
                chapter_db.close()

        chapter_thread = threading.Thread(target=_run_chapters, daemon=True)
        chapter_thread.start()
        logger.info(f"[Ingestion] Chapter generation dispatched to background thread for {document_id}")

    except Exception as e:
        logger.exception(f"Error processing document {document_id}")
        db.rollback()
        
        # Re-fetch the document since rollback clears the object state
        doc = db.query(Document).filter(Document.id == document_id).first()
        if doc:
            doc.status = "failed"
            doc.error_message = str(e)
            db.commit()
