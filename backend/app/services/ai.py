"""
Google Gemini client for the agreement assistant.

* Uses the public REST API with Python's standard library (no extra packages).
* The key is read from GEMINI_API_KEY in backend/.env (re-read on every call, so adding the key
  later doesn't need a code change). It is never logged or returned to the browser.
* GEMINI_MODEL picks the model (default below). If that model is retired, overloaded or rate-limited,
  the next stable "gemini-X.Y-flash" model available to the key is tried, and the one that works is remembered.
"""
import json
import os
import re
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from fastapi import HTTPException

from app.core.config import BACKEND_DIR

API = "https://generativelanguage.googleapis.com/v1beta"
DEFAULT_MODEL = "gemini-3.5-flash"  # checked Nov 2026; older 2.x models are closed to new keys
TIMEOUT = 90  # per attempt; at most two models are tried
_resolved_model: Optional[str] = None

# Identity numbers are never echoed back, even if the document contains them
AADHAAR_RE = re.compile(r"\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b")
PAN_RE = re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b")


def _key() -> Optional[str]:
    load_dotenv(BACKEND_DIR / ".env", override=False)
    k = (os.getenv("GEMINI_API_KEY") or "").strip()
    return k or None


def enabled() -> bool:
    return _key() is not None


def model_name() -> str:
    return _resolved_model or (os.getenv("GEMINI_MODEL") or DEFAULT_MODEL).strip()


def redact(text: str) -> str:
    text = AADHAAR_RE.sub("[ID number removed]", text or "")
    return PAN_RE.sub("[ID number removed]", text)


def _request(method: str, path: str, body: Optional[dict] = None) -> dict:
    key = _key()
    if not key:
        raise HTTPException(status_code=503, detail="The AI assistant isn't set up yet. An admin needs to add GEMINI_API_KEY on the server.")
    req = urllib.request.Request(
        f"{API}/{path}",
        data=json.dumps(body).encode("utf-8") if body is not None else None,
        method=method,
        headers={"Content-Type": "application/json", "x-goog-api-key": key},
    )
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read().decode("utf-8")).get("error", {})
        except Exception:
            msg = {}
        status = msg.get("status", "")
        if e.code == 404:
            raise _ModelMissing()
        if e.code == 429 or status == "RESOURCE_EXHAUSTED":
            raise _Retryable("The AI assistant is busy or has reached its usage limit. Please try again in a few minutes.")
        if e.code in (500, 503) or status == "UNAVAILABLE":
            raise _Retryable("The AI service is very busy right now. Please try again in a minute.")
        if e.code in (400, 401, 403) and ("API key" in msg.get("message", "") or status in ("PERMISSION_DENIED", "UNAUTHENTICATED")):
            raise HTTPException(status_code=503, detail="The AI assistant's key isn't valid. An admin needs to check GEMINI_API_KEY.")
        if e.code == 400:
            raise HTTPException(status_code=422, detail="The AI couldn't read that file. Try a clearer PDF or photo.")
        raise HTTPException(status_code=502, detail="The AI service returned an error. Please try again.")
    except TimeoutError:
        raise _Retryable("The AI took too long to answer. Please try again.")
    except urllib.error.URLError as e:
        if isinstance(getattr(e, "reason", None), TimeoutError):
            raise _Retryable("The AI took too long to answer. Please try again.")
        raise HTTPException(status_code=504, detail="Couldn't reach the AI service. Check the server's internet connection and try again.")


class _ModelMissing(Exception):
    pass


class _Retryable(Exception):
    """Overloaded, rate-limited or slow: worth trying another model."""
    def __init__(self, detail: str):
        self.detail = detail


STABLE_FLASH = re.compile(r"^gemini-(\d+(?:\.\d+)?)-flash$")
_model_list: List[str] = []


def _fallback_models() -> List[str]:
    """Stable Flash models for this key, newest first (cached for the process)."""
    global _model_list
    if not _model_list:
        try:
            data = _request("GET", "models?pageSize=200")
            names = [m["name"].split("/", 1)[1] for m in data.get("models", [])
                     if "generateContent" in m.get("supportedGenerationMethods", [])]
            _model_list = sorted((n for n in names if STABLE_FLASH.match(n)),
                                 key=lambda n: float(STABLE_FLASH.match(n).group(1)), reverse=True)
        except HTTPException:
            _model_list = []
    return _model_list


def generate(system: str, contents: List[Dict[str, Any]], want_json: bool = False, max_tokens: int = 4096) -> str:
    """contents: Gemini 'contents' list ({role: user|model, parts: [...]}). Returns the text reply (redacted)."""
    global _resolved_model
    body = {
        "systemInstruction": {"parts": [{"text": system}]},
        "contents": contents,
        "generationConfig": {"temperature": 0.2, "maxOutputTokens": max_tokens,
                             **({"responseMimeType": "application/json"} if want_json else {})},
    }
    # Try the remembered/configured model first, then one other stable Flash model
    order = [model_name()] + [m for m in _fallback_models() if m != model_name()]
    data, last = None, "No suitable Gemini model is available for this API key."
    for model in order[:2]:
        try:
            data = _request("POST", f"models/{model}:generateContent", body)
            _resolved_model = model
            break
        except _ModelMissing:
            continue
        except _Retryable as e:
            last = e.detail
            continue
    if data is None:
        raise HTTPException(status_code=503, detail=last)
    cands = data.get("candidates") or []
    if not cands:
        reason = (data.get("promptFeedback") or {}).get("blockReason")
        raise HTTPException(status_code=422, detail="The AI declined to answer that." if reason else "The AI returned no answer. Please try again.")
    parts = (cands[0].get("content") or {}).get("parts") or []
    text = "".join(p.get("text", "") for p in parts).strip()
    if not text:
        raise HTTPException(status_code=502, detail="The AI returned an empty answer. Please try again.")
    return redact(text)


def generate_json(system: str, contents: List[Dict[str, Any]], max_tokens: int = 6000) -> dict:
    raw = generate(system, contents, want_json=True, max_tokens=max_tokens)
    raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw.strip())
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        m = re.search(r"\{.*\}", raw, re.S)
        if m:
            try:
                return json.loads(m.group(0))
            except json.JSONDecodeError:
                pass
    raise HTTPException(status_code=502, detail="The AI's answer couldn't be read. Please try again.")


def file_part(mime: str, b64: str) -> dict:
    return {"inline_data": {"mime_type": mime, "data": b64}}
