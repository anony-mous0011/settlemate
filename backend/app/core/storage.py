"""
Private document storage for verification evidence.

Files live under backend/private_uploads/, which is NOT mounted as static files and
is git-ignored. They are only ever streamed through authenticated API endpoints.
"""
import base64
import binascii
import hashlib
import io
import os
import uuid
from pathlib import Path

from fastapi import HTTPException, status

from app.core.config import BACKEND_DIR

PRIVATE_ROOT = Path(os.getenv("PRIVATE_UPLOAD_DIR", str(BACKEND_DIR / "private_uploads"))).resolve()
VERIFICATION_DIR = PRIVATE_ROOT / "verification"

MAX_BYTES = 5 * 1024 * 1024  # 5 MB per file
MAX_DOCS_PER_ROUND = 10

# Detected from the file's leading bytes, never from the extension or client-sent MIME type
SIGNATURES = (
    (b"%PDF-", "application/pdf", "pdf"),
    (b"\xff\xd8\xff", "image/jpeg", "jpg"),
    (b"\x89PNG\r\n\x1a\n", "image/png", "png"),
)


def _bad(msg: str):
    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg)


def detect_type(data: bytes):
    for sig, mime, ext in SIGNATURES:
        if data.startswith(sig):
            return mime, ext
    return None, None


def _strip_image_metadata(data: bytes, mime: str) -> bytes:
    """Re-encode images so EXIF/GPS metadata is not stored. Falls back to the original on failure."""
    try:
        from PIL import Image  # Pillow is already installed

        with Image.open(io.BytesIO(data)) as img:
            img.load()
            out = io.BytesIO()
            if mime == "image/jpeg":
                img.convert("RGB").save(out, format="JPEG", quality=90)
            else:
                img.save(out, format="PNG")
            return out.getvalue()
    except Exception:
        _bad("That image file appears to be damaged. Please upload a clear JPG, PNG or PDF.")
    return data


def decode_and_validate(content_base64: str):
    """Decode a base64 upload and validate size + real file type. Returns (bytes, mime, ext)."""
    if not content_base64:
        _bad("The file is empty.")
    # Accept data URLs ("data:...;base64,XXXX") as well as raw base64
    if content_base64.startswith("data:") and "," in content_base64:
        content_base64 = content_base64.split(",", 1)[1]
    if len(content_base64) > (MAX_BYTES * 4) // 3 + 16:
        _bad("File is too large. The maximum size is 5 MB.")
    try:
        data = base64.b64decode(content_base64, validate=True)
    except (binascii.Error, ValueError):
        _bad("The file could not be read. Please try uploading it again.")
    if not data:
        _bad("The file is empty.")
    if len(data) > MAX_BYTES:
        _bad("File is too large. The maximum size is 5 MB.")
    mime, ext = detect_type(data)
    if not mime:
        _bad("Only PDF, JPG and PNG files are accepted.")
    if mime.startswith("image/"):
        data = _strip_image_metadata(data, mime)
    return data, mime, ext


def save_document(request_id: str, data: bytes, ext: str):
    """Write bytes to private storage. Returns (stored_name, sha256)."""
    folder = (VERIFICATION_DIR / request_id).resolve()
    if PRIVATE_ROOT not in folder.parents:
        _bad("Invalid storage location.")
    folder.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}.{ext}"
    (folder / stored_name).write_bytes(data)
    return stored_name, hashlib.sha256(data).hexdigest()


def document_path(request_id: str, stored_name: str) -> Path:
    path = (VERIFICATION_DIR / request_id / stored_name).resolve()
    if PRIVATE_ROOT not in path.parents or not path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
    return path


def delete_document_file(request_id: str, stored_name: str) -> None:
    try:
        path = (VERIFICATION_DIR / request_id / stored_name).resolve()
        if PRIVATE_ROOT in path.parents and path.is_file():
            path.unlink()
    except OSError:
        pass


def secure_file_headers(filename: str) -> dict:
    safe = "".join(c for c in filename if c.isalnum() or c in "._- ")[:120] or "document"
    return {
        "Content-Disposition": f'inline; filename="{safe}"',
        "Cache-Control": "no-store, private",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    }


# ---- Review photos (public only after moderation) ----
REVIEW_PHOTO_DIR = PRIVATE_ROOT / "review_photos"
MAX_REVIEW_PHOTOS = 3


def save_review_photo(review_id: str, data: bytes, ext: str):
    """Store a moderated-later review photo. Returns (stored_name, sha256)."""
    folder = (REVIEW_PHOTO_DIR / review_id).resolve()
    if PRIVATE_ROOT not in folder.parents:
        _bad("Invalid storage location.")
    folder.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}.{ext}"
    (folder / stored_name).write_bytes(data)
    return stored_name, hashlib.sha256(data).hexdigest()


def review_photo_path(review_id: str, stored_name: str) -> Path:
    path = (REVIEW_PHOTO_DIR / review_id / stored_name).resolve()
    if PRIVATE_ROOT not in path.parents or not path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo not found")
    return path


def delete_review_photo_file(review_id: str, stored_name: str) -> None:
    try:
        path = (REVIEW_PHOTO_DIR / review_id / stored_name).resolve()
        if PRIVATE_ROOT in path.parents and path.is_file():
            path.unlink()
    except OSError:
        pass


# ---- Rent agreements (AI review / tenancy evidence). Deleted automatically after a short retention period. ----
AGREEMENT_DIR = PRIVATE_ROOT / "agreements"


def save_agreement_file(user_id: str, data: bytes, ext: str):
    folder = (AGREEMENT_DIR / user_id).resolve()
    if PRIVATE_ROOT not in folder.parents:
        _bad("Invalid storage location.")
    folder.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}.{ext}"
    (folder / stored_name).write_bytes(data)
    return stored_name, hashlib.sha256(data).hexdigest()


def agreement_path(user_id: str, stored_name: str) -> Path:
    path = (AGREEMENT_DIR / user_id / stored_name).resolve()
    if PRIVATE_ROOT not in path.parents or not path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found")
    return path


def delete_agreement_file(user_id: str, stored_name: str) -> None:
    try:
        path = (AGREEMENT_DIR / user_id / stored_name).resolve()
        if PRIVATE_ROOT in path.parents and path.is_file():
            path.unlink()
    except OSError:
        pass
