"""
Tiny, idempotent schema/data migrations run at startup.

The project has no Alembic, and `Base.metadata.create_all` never alters existing
tables, so new columns are added here with ALTER TABLE. Every step is safe to
run on every boot.
"""
from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

# table -> {column: SQL type/default}
NEW_COLUMNS = {
    "users": {
        "provider_profile": "JSON",
        "status": "VARCHAR(20) NOT NULL DEFAULT 'active'",
        "suspended_reason": "TEXT",
        "suspended_at": "DATETIME",
        "identity_status": "VARCHAR(30) NOT NULL DEFAULT 'unverified'",
        "identity_checked_at": "DATETIME",
        "identity_checked_by": "VARCHAR(36)",
    },
    "connections": {"property_id": "VARCHAR(36)"},
    "properties": {
        "status": "VARCHAR(20) NOT NULL DEFAULT 'Active'",
        "furnishing": "VARCHAR(100)",
        "preferred_tenant": "VARCHAR(150)",
        "food_policy": "VARCHAR(150)",
        "lease_term": "VARCHAR(100)",
        "photos": "JSON",
        "verification_status": "VARCHAR(30) NOT NULL DEFAULT 'draft'",
        "moderation_status": "VARCHAR(20) NOT NULL DEFAULT 'visible'",
        "moderation_reason": "TEXT",
        "locality_id": "VARCHAR(36)",
    },
}

# Canonical localities: (slug, name, city, state_code, keywords for auto-mapping free-text locations)
SEED_LOCALITIES = [
    ("old-rajinder-nagar", "Old Rajinder Nagar", "Delhi", "DL", ["rajinder nagar", "rajendra place"]),
    ("karol-bagh", "Karol Bagh", "Delhi", "DL", ["karol bagh"]),
    ("hauz-khas", "Hauz Khas", "Delhi", "DL", ["hauz khas"]),
    ("mukherjee-nagar", "Mukherjee Nagar", "Delhi", "DL", ["mukherjee nagar"]),
    ("laxmi-nagar", "Laxmi Nagar", "Delhi", "DL", ["laxmi nagar"]),
    ("gurugram", "Gurugram", "Gurugram", "HR", ["gurugram", "gurgaon", "cyber city", "golf course road"]),
    ("noida-sector-62", "Noida Sector 62", "Noida", "UP", ["noida"]),
]

# Legacy hard-coded ids used by the old demo code -> the real account's email
LEGACY_ID_ALIASES = {
    "own-neha": "neha2004@gmail.com",
    "usr-neha": "neha2004@gmail.com",
    "0612321b-5218-4e15-ab3c-47054c9a5d74": "neha2004@gmail.com",
    "3df3f8eb-21f2-43b0-b7cb-7072fbc7ccca": "jhakajal2004@gmail.com",
    "7b195f13-618e-499c-82f1-c74673597118": "kartik2004@gmail.com",
    "usr-kriti": "kriti2004@gmail.com",
    "usr-rajesh": "rajesh.k@example.com",
}


def _add_missing_columns(engine: Engine) -> None:
    insp = inspect(engine)
    with engine.begin() as conn:
        for table, cols in NEW_COLUMNS.items():
            if not insp.has_table(table):
                continue
            existing = {c["name"] for c in insp.get_columns(table)}
            for name, ddl in cols.items():
                if name not in existing:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))


def _clean_connections(engine: Engine) -> None:
    with engine.begin() as conn:
        user_ids = {r[0] for r in conn.execute(text("SELECT id FROM users"))}
        email_to_id = {r[1]: r[0] for r in conn.execute(text("SELECT id, email FROM users"))}

        def resolve(uid: str):
            if uid in user_ids:
                return uid
            email = LEGACY_ID_ALIASES.get(uid)
            return email_to_id.get(email) if email else None

        # 1. Repoint messages that used legacy ids; drop ones we can't resolve.
        for mid, s, r in conn.execute(text("SELECT id, sender_id, receiver_id FROM messages")).fetchall():
            rs, rr = resolve(s), resolve(r)
            if not rs or not rr or rs == rr:
                conn.execute(text("DELETE FROM messages WHERE id=:id"), {"id": mid})
            elif (rs, rr) != (s, r):
                conn.execute(text("UPDATE messages SET sender_id=:s, receiver_id=:r WHERE id=:id"),
                             {"s": rs, "r": rr, "id": mid})

        # 2. Resolve connections, keep one per unordered pair (accepted wins).
        rank = {"accepted": 0, "pending": 1, "declined": 2}
        rows = conn.execute(text(
            "SELECT id, from_user_id, to_user_id, status FROM connections ORDER BY created_at"
        )).fetchall()
        keep = {}  # pair -> (id, from, to, status)
        for cid, f, t, st in rows:
            rf, rt = resolve(f), resolve(t)
            if not rf or not rt or rf == rt:
                conn.execute(text("DELETE FROM connections WHERE id=:id"), {"id": cid})
                continue
            pair = frozenset((rf, rt))
            prev = keep.get(pair)
            if prev is None or rank.get(st, 3) < rank.get(prev[3], 3):
                if prev is not None:
                    conn.execute(text("DELETE FROM connections WHERE id=:id"), {"id": prev[0]})
                keep[pair] = (cid, rf, rt, st)
            else:
                conn.execute(text("DELETE FROM connections WHERE id=:id"), {"id": cid})
        for cid, rf, rt, _ in keep.values():
            conn.execute(text("UPDATE connections SET from_user_id=:f, to_user_id=:t WHERE id=:id"),
                         {"f": rf, "t": rt, "id": cid})

        # 3. Any pair that already has chat history gets an accepted connection,
        #    so strict "connected users only" messaging doesn't hide old chats.
        pairs = conn.execute(text("SELECT DISTINCT sender_id, receiver_id FROM messages")).fetchall()
        for s, r in pairs:
            pair = frozenset((s, r))
            existing = keep.get(pair)
            if existing is None:
                import uuid
                cid = str(uuid.uuid4())
                conn.execute(text(
                    "INSERT INTO connections (id, from_user_id, to_user_id, status, created_at) "
                    "VALUES (:id, :f, :t, 'accepted', CURRENT_TIMESTAMP)"
                ), {"id": cid, "f": s, "t": r})
                keep[pair] = (cid, s, r, "accepted")


def _audit_log_triggers(engine: Engine) -> None:
    """Make admin_audit_logs append-only at the database level."""
    if engine.dialect.name != "sqlite":
        return
    with engine.begin() as conn:
        conn.execute(text(
            "CREATE TRIGGER IF NOT EXISTS audit_logs_no_update BEFORE UPDATE ON admin_audit_logs "
            "BEGIN SELECT RAISE(ABORT, 'audit log entries are immutable'); END;"
        ))
        conn.execute(text(
            "CREATE TRIGGER IF NOT EXISTS audit_logs_no_delete BEFORE DELETE ON admin_audit_logs "
            "BEGIN SELECT RAISE(ABORT, 'audit log entries are immutable'); END;"
        ))


def _seed_localities_and_map(engine: Engine) -> None:
    """Create the canonical localities once and map unmapped listings by keyword (admins can fix)."""
    import json
    import uuid
    insp = inspect(engine)
    if not insp.has_table("localities"):
        return
    with engine.begin() as conn:
        existing = {r[0] for r in conn.execute(text("SELECT slug FROM localities"))}
        for slug, name, city, state, kws in SEED_LOCALITIES:
            if slug not in existing:
                conn.execute(text(
                    "INSERT INTO localities (id, slug, name, city, state_code, keywords, is_active, created_at) "
                    "VALUES (:id, :slug, :name, :city, :state, :kw, 1, CURRENT_TIMESTAMP)"
                ), {"id": str(uuid.uuid4()), "slug": slug, "name": name, "city": city, "state": state,
                    "kw": json.dumps(kws)})
        locs = [(r[0], json.loads(r[1] or "[]")) for r in conn.execute(text("SELECT id, keywords FROM localities"))]
        for pid, loc_text in conn.execute(text("SELECT id, location FROM properties WHERE locality_id IS NULL")).fetchall():
            lid = match_locality(loc_text, locs)
            if lid:
                conn.execute(text("UPDATE properties SET locality_id=:l WHERE id=:p"), {"l": lid, "p": pid})


def match_locality(location_text, localities):
    """Return the id of the first locality whose keyword appears in the free-text location."""
    low = (location_text or "").lower()
    for lid, kws in localities:
        if any(k in low for k in kws):
            return lid
    return None


def run_migrations(engine: Engine) -> None:
    _add_missing_columns(engine)
    _clean_connections(engine)
    _audit_log_triggers(engine)
    _seed_localities_and_map(engine)
    # Paperwork Copilot full-text index (SQLite FTS5, built in; falls back to basic search if missing)
    from app.services.paperwork import ensure_fts
    ensure_fts(engine)
