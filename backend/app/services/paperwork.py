"""
Paperwork Copilot search (no AI).

* Source text is split into passages and indexed with SQLite FTS5 (BM25, porter stemming).
* Only APPROVED sources for the chosen state + All India are ever searched.
* Results are approved FAQs (each citing an approved source) and verbatim passages. Nothing is
  paraphrased or generated, so nothing can be "made up". No match -> we say we couldn't verify it.
"""
import hashlib
import re
from typing import List, Optional

from sqlalchemy import text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from app.models.paperwork import JURISDICTIONS, KnowledgeChunk, KnowledgeFaq, KnowledgeSource

DISCLAIMER = (
    "This is general information from official sources approved by SettleMate's team, not legal advice. "
    "Rules change and depend on your situation. Check the linked source, and talk to a lawyer or the "
    "relevant department before you sign or pay."
)
NOT_FOUND = (
    "We couldn't find this in the official sources we've checked for {place}. We won't guess. "
    "Please ask the relevant government department or a lawyer."
)

CHUNK_TARGET = 1200
STOPWORDS = set(
    "a an and are as at be by can do does for from how i if in is it its me my of on or our should "
    "the their them there this to was we what when where which who why will with you your have has "
    "need get any much many about after before into than then also not no yes".split()
)
# Words in almost every rental question: useful for passage search, too generic to pick an answer
FAQ_GENERIC = {"landlord", "tenant", "owner", "flat", "house", "room", "premis", "rent", "rental", "agreement", "property"}
_fts_available: Optional[bool] = None


# ---------- FTS index ----------
def ensure_fts(engine: Engine) -> bool:
    """Create the FTS5 table if SQLite supports it. Falls back to LIKE search otherwise."""
    global _fts_available
    try:
        with engine.begin() as conn:
            conn.execute(text(
                "CREATE VIRTUAL TABLE IF NOT EXISTS knowledge_chunks_fts "
                "USING fts5(content, chunk_id UNINDEXED, tokenize='porter unicode61')"
            ))
        _fts_available = True
    except Exception:
        _fts_available = False
    return _fts_available


def fts_on(db: Session) -> bool:
    global _fts_available
    if _fts_available is None:
        ensure_fts(db.get_bind())
    return bool(_fts_available)


def _index_chunks(db: Session, chunks: List[KnowledgeChunk]) -> None:
    if not fts_on(db):
        return
    for c in chunks:
        db.execute(text("INSERT INTO knowledge_chunks_fts (content, chunk_id) VALUES (:c, :id)"),
                   {"c": c.content, "id": c.id})


def _unindex_source(db: Session, source: KnowledgeSource) -> None:
    if not fts_on(db) or not source.chunks:
        return
    for c in source.chunks:
        db.execute(text("DELETE FROM knowledge_chunks_fts WHERE chunk_id = :id"), {"id": c.id})


def remove_source_index(db: Session, source: KnowledgeSource) -> None:
    _unindex_source(db, source)


# ---------- chunking ----------
HEADING_RE = re.compile(r"^(#{1,3}\s+.+|(section|rule|clause|chapter|article|schedule)\s+[\w().-]+.*)$", re.I)


def split_into_chunks(raw: str) -> List[dict]:
    """
    Split pasted source text into passages of ~1200 characters on paragraph boundaries.
    A line like '## Section 7 - Security deposit' (or 'Section 7 ...') becomes the section reference
    for the passages that follow it, so citations can point to the right part of the document.
    """
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", raw.replace("\r\n", "\n")) if p.strip()]
    out: List[dict] = []
    section: Optional[str] = None
    buf: List[str] = []

    def flush():
        if buf:
            body = "\n\n".join(buf).strip()
            if body:
                out.append({"section_ref": section, "content": body})
            buf.clear()

    for p in paragraphs:
        first, _, rest = p.partition("\n")
        if HEADING_RE.match(first.strip()) and len(first) <= 160:
            flush()
            section = first.lstrip("# ").strip()
            p = rest.strip()
            if not p:
                continue
        if buf and sum(len(b) for b in buf) + len(p) > CHUNK_TARGET:
            flush()
        # Very long paragraphs are split on sentence ends
        while len(p) > CHUNK_TARGET * 1.5:
            cut = p.rfind(". ", 0, CHUNK_TARGET)
            cut = cut + 1 if cut > CHUNK_TARGET // 2 else CHUNK_TARGET
            buf.append(p[:cut].strip())
            flush()
            p = p[cut:].strip()
        if p:
            buf.append(p)
    flush()
    return out


def replace_content(db: Session, source: KnowledgeSource, raw: str) -> int:
    """Replace a source's text with a new version. Returns the number of passages."""
    _unindex_source(db, source)
    source.chunks.clear()
    db.flush()
    source.content_version = (source.content_version or 0) + 1
    new = []
    for i, part in enumerate(split_into_chunks(raw)):
        c = KnowledgeChunk(
            source_id=source.id, version=source.content_version, chunk_index=i,
            section_ref=(part["section_ref"] or None) and part["section_ref"][:160],
            content=part["content"], content_hash=hashlib.sha256(part["content"].encode()).hexdigest(),
        )
        source.chunks.append(c)
        new.append(c)
    db.flush()
    _index_chunks(db, new)
    return len(new)


# ---------- search ----------
def tokens(q: str) -> List[str]:
    seen, out = set(), []
    for t in re.findall(r"[a-z0-9]+", (q or "").lower()):
        if len(t) < 2 or t in STOPWORDS or t in seen:
            continue
        seen.add(t)
        out.append(t)
    return out[:12]


def _stem(t: str) -> str:
    for suf in ("ing", "ed", "es", "s"):
        if len(t) > len(suf) + 3 and t.endswith(suf):
            return t[: -len(suf)]
    return t


def citation(s: KnowledgeSource, section_ref: Optional[str] = None) -> dict:
    return {
        "source_id": s.id,
        "title": s.title,
        "url": s.source_url,
        "department": s.department,
        "jurisdiction": s.jurisdiction_code,
        "jurisdiction_name": JURISDICTIONS.get(s.jurisdiction_code, s.jurisdiction_code),
        "official": s.is_official,
        "source_type": s.source_type,
        "section": section_ref,
        "effective_date": s.effective_date,
        "last_verified_at": s.last_verified_at,
    }


def faq_view(f: KnowledgeFaq) -> dict:
    return {
        "id": f.id,
        "question": f.question,
        "answer": f.answer,
        "topic": f.topic,
        "audience": f.audience,
        "quote": f.source_quote,
        "citation": citation(f.source, f.section_ref),
    }


def live_faqs(db: Session, jurisdiction: str, role: Optional[str]) -> List[KnowledgeFaq]:
    q = (
        db.query(KnowledgeFaq)
        .join(KnowledgeSource, KnowledgeSource.id == KnowledgeFaq.source_id)
        .filter(
            KnowledgeFaq.status == "approved",
            KnowledgeSource.status == "approved",  # an outdated source silently retires its FAQs
            KnowledgeFaq.jurisdiction_code.in_((jurisdiction, "IN")),
        )
    )
    if role:
        q = q.filter(KnowledgeFaq.audience.in_(("all", role)))
    return q.order_by(KnowledgeFaq.jurisdiction_code.desc(), KnowledgeFaq.question).all()


def _faq_matches(faqs: List[KnowledgeFaq], toks: List[str]) -> List[KnowledgeFaq]:
    if not toks:
        return []
    stems = [_stem(t) for t in toks if t not in FAQ_GENERIC and _stem(t) not in FAQ_GENERIC] or [_stem(t) for t in toks]
    need = 1 if len(stems) <= 2 else 2
    scored = []
    for f in faqs:
        hay = f"{f.question} {f.question} {f.answer} {f.topic or ''}".lower().replace("_", " ")
        words = {_stem(w) for w in re.findall(r"[a-z0-9]+", hay)}
        hits = sum(1 for s in stems if s in words)
        if hits >= need:
            # Question words count more than answer words
            qwords = {_stem(w) for w in re.findall(r"[a-z0-9]+", f.question.lower())}
            scored.append((hits + 0.5 * sum(1 for s in stems if s in qwords), f))
    scored.sort(key=lambda x: -x[0])
    return [f for _, f in scored[:3]]


def _passages(db: Session, toks: List[str], jurisdiction: str, limit: int = 4) -> List[dict]:
    if not toks:
        return []
    allowed = (jurisdiction, "IN")
    if fts_on(db):
        match = " OR ".join(f'"{t}"' for t in toks)
        rows = db.execute(text(
            "SELECT f.chunk_id, snippet(knowledge_chunks_fts, 0, '[[', ']]', ' … ', 40) AS snip, bm25(knowledge_chunks_fts) AS score "
            "FROM knowledge_chunks_fts f "
            "JOIN knowledge_chunks c ON c.id = f.chunk_id "
            "JOIN knowledge_sources s ON s.id = c.source_id "
            "WHERE knowledge_chunks_fts MATCH :m AND s.status = 'approved' AND s.jurisdiction_code IN (:j1, :j2) "
            "ORDER BY score LIMIT :lim"
        ), {"m": match, "j1": allowed[0], "j2": allowed[1], "lim": limit * 3}).fetchall()
        ids = [(r[0], r[1]) for r in rows]
    else:
        like = db.query(KnowledgeChunk).join(KnowledgeSource).filter(
            KnowledgeSource.status == "approved", KnowledgeSource.jurisdiction_code.in_(allowed))
        ids = []
        for c in like.all():
            low = c.content.lower()
            if any(_stem(t) in low for t in toks):
                ids.append((c.id, None))
    out, seen_sources = [], {}
    stems = [_stem(t) for t in toks]
    need = 1 if len(stems) <= 2 else 2
    for cid, snip in ids:
        c = db.query(KnowledgeChunk).filter(KnowledgeChunk.id == cid).first()
        if not c:
            continue
        low = c.content.lower()
        if sum(1 for s in stems if s in low) < need:  # require real overlap, not one stray common word
            continue
        if seen_sources.get(c.source_id, 0) >= 2:  # at most 2 passages per source
            continue
        seen_sources[c.source_id] = seen_sources.get(c.source_id, 0) + 1
        out.append({
            "id": c.id,
            "excerpt": c.content,
            "highlight": snip,
            "citation": citation(c.source, c.section_ref),
        })
        if len(out) >= limit:
            break
    return out


def search(db: Session, question: str, jurisdiction: str, role: Optional[str]) -> dict:
    toks = tokens(question)
    faqs = _faq_matches(live_faqs(db, jurisdiction, role), toks)
    passages = _passages(db, toks, jurisdiction)
    found = bool(faqs or passages)
    place = JURISDICTIONS.get(jurisdiction, jurisdiction)
    return {
        "question": question,
        "jurisdiction": jurisdiction,
        "jurisdiction_name": place,
        "verified": found,
        "message": None if found else NOT_FOUND.format(place=place),
        "faqs": [faq_view(f) for f in faqs],
        "passages": passages,
        "disclaimer": DISCLAIMER,
    }
