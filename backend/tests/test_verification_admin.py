"""
Verification + admin portal tests.

Runs against a THROWAWAY copy of settlemate.db and a temporary upload folder,
so the real demo data and documents are never touched.

    cd backend
    python tests/test_verification_admin.py
"""
import base64
import io
import os
import shutil
import sqlite3
import sys
import tempfile
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
ROOT = BACKEND.parent
TMP = Path(tempfile.mkdtemp(prefix="settlemate-test-"))
shutil.copy(ROOT / "settlemate.db", TMP / "test.db")
os.environ["DATABASE_URL"] = f"sqlite:///{(TMP / 'test.db').as_posix()}"
os.environ["PRIVATE_UPLOAD_DIR"] = str(TMP / "uploads")
sys.path.insert(0, str(BACKEND))

from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402
from app.main import app  # noqa: E402

FAILS = []


def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {extra}"))
    if not cond:
        FAILS.append(name)


def pdf_b64():
    return base64.b64encode(b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF").decode()


def jpeg_with_exif_b64():
    img = Image.new("RGB", (40, 30), (200, 100, 50))
    exif = img.getexif()
    exif[0x010F] = "SecretCameraMaker"  # Make tag
    buf = io.BytesIO()
    img.save(buf, format="JPEG", exif=exif)
    return base64.b64encode(buf.getvalue()).decode()


with TestClient(app) as c:
    def login(email, pw="password123"):
        r = c.post("/api/v1/auth/login", json={"email": email, "password": pw})
        assert r.status_code == 200, r.text
        return {"Authorization": f"Bearer {r.json()['access_token']}"}, r.json()["user"]

    def signup(email, role):
        r = c.post("/api/v1/auth/signup", json={"email": email, "password": "secret99", "name": f"T {role}", "role": role})
        assert r.status_code == 200, r.text
        return {"Authorization": f"Bearer {r.json()['access_token']}"}, r.json()["user"]

    admin_h, admin = login("admin@settlemate.in")
    owner_h, owner = signup("t.owner@test.com", "owner")
    broker_h, broker = signup("t.broker@test.com", "broker")
    reloc_h, reloc = signup("t.reloc@test.com", "relocator")

    # ---- access control ----
    for h, who in ((owner_h, "owner"), (broker_h, "broker"), (reloc_h, "relocator")):
        check(f"{who} gets 403 on admin metrics", c.get("/api/v1/admin/metrics", headers=h).status_code == 403)
        check(f"{who} gets 403 on admin users", c.get("/api/v1/admin/users", headers=h).status_code == 403)
    check("anonymous gets 401 on admin", c.get("/api/v1/admin/metrics").status_code == 401)
    check("signup can't create admin", c.post("/api/v1/auth/signup", json={
        "email": "x@test.com", "password": "secret99", "name": "x", "role": "admin"}).status_code == 422)
    m = c.get("/api/v1/admin/metrics", headers=admin_h)
    check("admin metrics from DB", m.status_code == 200 and m.json()["owners"] >= 1 and "pending_verifications" in m.json(), m.text)
    users = c.get("/api/v1/admin/users", headers=admin_h).json()
    check("admin user list has no password hashes", all("password" not in str(k) for u in users for k in u), users[:1])

    # ---- identity verification (relocator) ----
    r = c.post("/api/v1/verification/identity", headers=reloc_h).json()
    ident_id = r["id"]
    check("relocator identity request created as draft", r["status"] == "draft" and r["kind"] == "identity")
    sub = c.post(f"/api/v1/verification/requests/{ident_id}/submit", headers=reloc_h)
    check("can't submit identity without ID document", sub.status_code == 400, sub.text)
    bad = c.post(f"/api/v1/verification/requests/{ident_id}/documents", headers=reloc_h, json={
        "doc_type": "identity_proof", "filename": "evil.pdf",
        "content_base64": base64.b64encode(b"MZ\x90\x00 fake exe").decode()})
    check("renamed .exe rejected by magic bytes", bad.status_code == 400, bad.text)
    big = c.post(f"/api/v1/verification/requests/{ident_id}/documents", headers=reloc_h, json={
        "doc_type": "identity_proof", "filename": "big.pdf",
        "content_base64": base64.b64encode(b"%PDF-" + b"0" * (6 * 1024 * 1024)).decode()})
    check("6 MB file rejected", big.status_code == 400, big.text[:120])
    up = c.post(f"/api/v1/verification/requests/{ident_id}/documents", headers=reloc_h, json={
        "doc_type": "identity_proof", "filename": "aadhaar.jpg", "content_base64": jpeg_with_exif_b64()})
    check("valid JPEG uploaded", up.status_code == 200 and len(up.json()["documents"]) == 1, up.text)
    doc_id = up.json()["documents"][0]["id"]
    stored = list((TMP / "uploads").rglob("*.jpg"))
    check("file stored in private folder", len(stored) == 1)
    with Image.open(stored[0]) as im:
        check("EXIF stripped from stored image", 0x010F not in im.getexif())
    check("owner can view own document", c.get(f"/api/v1/verification/documents/{doc_id}", headers=reloc_h).status_code == 200)
    check("other user gets 404 for document", c.get(f"/api/v1/verification/documents/{doc_id}", headers=owner_h).status_code == 404)
    check("other user gets 404 for request", c.get(f"/api/v1/verification/requests/{ident_id}", headers=owner_h).status_code == 404)
    check("document not served as a public path", c.get(f"/private_uploads/{stored[0].name}").status_code == 404)
    dl = c.get(f"/api/v1/admin/documents/{doc_id}", headers=admin_h)
    check("admin can view document with no-store headers", dl.status_code == 200 and "no-store" in dl.headers.get("cache-control", ""))
    sub = c.post(f"/api/v1/verification/requests/{ident_id}/submit", headers=reloc_h)
    check("identity submitted", sub.status_code == 200 and sub.json()["status"] == "submitted", sub.text)
    check("applicant can't edit after submit", c.put(f"/api/v1/verification/requests/{ident_id}", headers=reloc_h,
                                                       json={"declared_full_name": "x"}).status_code == 409)

    queue = c.get("/api/v1/admin/verifications?status=queue", headers=admin_h).json()
    check("identity request in admin queue", any(q["id"] == ident_id for q in queue))
    ap = c.post(f"/api/v1/admin/verifications/{ident_id}/approve", headers=admin_h, json={})
    check("approve refused before identity check passed", ap.status_code == 409, ap.text)
    rj = c.post(f"/api/v1/admin/verifications/{ident_id}/reject", headers=admin_h, json={"reason": ""})
    check("reject without reason refused", rj.status_code == 422)
    c.post(f"/api/v1/admin/verifications/{ident_id}/start-review", headers=admin_h)
    ck = c.put(f"/api/v1/admin/verifications/{ident_id}/checks/identity", headers=admin_h,
               json={"result": "passed", "notes": "Name and photo match the account."})
    check("admin marks identity passed", ck.status_code == 200 and ck.json()["can_approve"], ck.text)
    ap = c.post(f"/api/v1/admin/verifications/{ident_id}/approve", headers=admin_h, json={"note": "ok"})
    check("identity approved", ap.status_code == 200 and ap.json()["status"] == "approved", ap.text)
    me = c.get("/api/v1/auth/me", headers=reloc_h).json()
    check("relocator identity_status verified", me["identity_status"] == "verified", me)

    # ---- relocator verification is visible to others ----
    sid = c.post("/api/v1/verification/identity", headers=reloc_h).json()
    check("relocator may add a student ID doc type", "student_id" in sid["allowed_doc_types"] and "employment_proof" in sid["allowed_doc_types"])
    demand = {m["id"]: m for m in c.get("/api/v1/matches", headers=owner_h).json()}
    check("owner sees relocator as ID verified in demand", demand.get(reloc["id"], {}).get("identity_verified") is True, demand.get(reloc["id"]))
    conn = c.post("/api/v1/connections", headers=reloc_h, json={"to_user_id": owner["id"], "note": "hi"}).json()
    check("connection carries relocator's verified flag", conn.get("from_user_identity_verified") is True and conn.get("to_user_identity_verified") is False, conn)

    # ---- property verification (broker) ----
    prop = c.post("/api/v1/properties", headers=broker_h, json={
        "title": "T Broker Flat", "price_per_month": 15000, "location": "Old Rajinder Nagar"}).json()
    pr = c.post(f"/api/v1/verification/properties/{prop['id']}", headers=broker_h).json()
    preq = pr["id"]
    check("broker property request needs listing_authority",
          any(ch["check_type"] == "listing_authority" and ch["required"] for ch in pr["checks"]), pr["checks"])
    c.put(f"/api/v1/verification/requests/{preq}", headers=broker_h,
          json={"declared_owner_name": "Real Owner", "declared_address": "12 Old Rajinder Nagar"})
    c.post(f"/api/v1/verification/requests/{preq}/documents", headers=broker_h, json={
        "doc_type": "sale_deed", "filename": "deed.pdf", "content_base64": pdf_b64()})
    sub = c.post(f"/api/v1/verification/requests/{preq}/submit", headers=broker_h)
    check("broker can't submit without owner authorisation", sub.status_code == 400, sub.text)
    c.post(f"/api/v1/verification/requests/{preq}/documents", headers=broker_h, json={
        "doc_type": "owner_authorisation", "filename": "auth.pdf", "content_base64": pdf_b64()})
    sub = c.post(f"/api/v1/verification/requests/{preq}/submit", headers=broker_h)
    check("broker submits property", sub.status_code == 200 and sub.json()["status"] == "submitted", sub.text)

    feed = {p["id"]: p for p in c.get("/api/v1/properties").json()}
    check("no labels before review", feed[prop["id"]]["verification"]["labels"] == [], feed[prop["id"]]["verification"])

    c.put(f"/api/v1/admin/verifications/{preq}/checks/identity", headers=admin_h,
          json={"result": "passed", "notes": "ID matches"})
    d = c.put(f"/api/v1/admin/verifications/{preq}/checks/ownership_documents", headers=admin_h,
              json={"result": "passed", "notes": "Deed names Real Owner"}).json()
    check("status derived: identity_checked (authority still pending)", d["status"] == "identity_checked", d["status"])
    ap = c.post(f"/api/v1/admin/verifications/{preq}/approve", headers=admin_h, json={})
    check("broker approval needs listing authority, not ownership", ap.status_code == 409, ap.text)
    info = c.post(f"/api/v1/admin/verifications/{preq}/request-info", headers=admin_h,
                  json={"reason": "Authorisation letter must be signed by the owner."})
    check("request more info", info.json()["status"] == "more_info_required")
    c.post(f"/api/v1/verification/requests/{preq}/documents", headers=broker_h, json={
        "doc_type": "owner_authorisation", "filename": "auth-signed.pdf", "content_base64": pdf_b64()})
    re = c.post(f"/api/v1/verification/requests/{preq}/submit", headers=broker_h).json()
    check("resubmission increments round", re["round"] == 2 and re["status"] == "submitted", re)
    c.put(f"/api/v1/admin/verifications/{preq}/checks/listing_authority", headers=admin_h,
          json={"result": "passed", "notes": "Signed authorisation present"})
    ap = c.post(f"/api/v1/admin/verifications/{preq}/approve", headers=admin_h, json={})
    check("broker property approved", ap.status_code == 200 and ap.json()["status"] == "approved", ap.text)
    labels = {p["id"]: p for p in c.get("/api/v1/properties").json()}[prop["id"]]["verification"]["labels"]
    check("public labels = only passed checks",
          labels == ["Identity Checked", "Ownership Documents Reviewed", "Listing Authority Reviewed"], labels)
    check("no physical inspection label", "Property Physically Inspected" not in labels)

    # ---- reports + suspension ----
    rp = c.post("/api/v1/reports", headers=reloc_h, json={
        "target_type": "property", "target_id": prop["id"], "category": "scam_or_fraud", "details": "Asked for advance"})
    check("relocator reports listing", rp.status_code == 201, rp.text)
    dup = c.post("/api/v1/reports", headers=reloc_h, json={
        "target_type": "property", "target_id": prop["id"], "category": "other"})
    check("duplicate open report not created", dup.json()["id"] == rp.json()["id"])
    check("report shows in admin metrics", c.get("/api/v1/admin/metrics", headers=admin_h).json()["reported_properties"] >= 1)
    sp = c.post(f"/api/v1/admin/properties/{prop['id']}/suspend", headers=admin_h, json={"reason": "Fraud report"})
    check("admin suspends listing", sp.status_code == 200)
    check("suspended listing hidden from Places", prop["id"] not in {p["id"] for p in c.get("/api/v1/properties").json()})
    enq = c.post("/api/v1/connections", headers=reloc_h, json={"to_user_id": broker["id"], "property_id": prop["id"]})
    check("can't enquire about suspended listing", enq.status_code == 404, enq.text)
    c.post(f"/api/v1/admin/properties/{prop['id']}/restore", headers=admin_h, json={"reason": "Investigated, false alarm"})
    check("restored listing visible again", prop["id"] in {p["id"] for p in c.get("/api/v1/properties").json()})

    su = c.post(f"/api/v1/admin/users/{owner['id']}/suspend", headers=admin_h, json={"reason": "Spam"})
    check("admin suspends user", su.status_code == 200)
    check("suspended user's token stops working", c.get("/api/v1/auth/me", headers=owner_h).status_code == 401)
    lg = c.post("/api/v1/auth/login", json={"email": "t.owner@test.com", "password": "secret99"})
    check("suspended user can't log in", lg.status_code == 403, lg.text)
    check("admin can't suspend admin", c.post(f"/api/v1/admin/users/{admin['id']}/suspend", headers=admin_h,
                                              json={"reason": "test"}).status_code == 403)
    c.post(f"/api/v1/admin/users/{owner['id']}/reactivate", headers=admin_h, json={"reason": "Appeal accepted"})
    check("reactivated user can log in", c.post("/api/v1/auth/login", json={
        "email": "t.owner@test.com", "password": "secret99"}).status_code == 200)

    # ---- audit log ----
    logs = c.get("/api/v1/admin/audit-logs", headers=admin_h).json()
    actions = {l["action"] for l in logs}
    check("audit log records decisions",
          {"verification.approve", "verification.request_info", "property.suspend", "user.suspend", "user.reactivate"} <= actions,
          actions)
    db = sqlite3.connect(TMP / "test.db")
    try:
        db.execute("UPDATE admin_audit_logs SET reason='tampered'")
        db.commit()
        check("audit log rows can't be updated", False, "update succeeded")
    except sqlite3.DatabaseError:
        check("audit log rows can't be updated", True)
    try:
        db.execute("DELETE FROM admin_audit_logs")
        db.commit()
        check("audit log rows can't be deleted", False, "delete succeeded")
    except sqlite3.DatabaseError:
        check("audit log rows can't be deleted", True)
    db.close()

    # ---- regression: existing messaging still works ----
    kh, _ = login("jhakajal2004@gmail.com")
    msgs = c.get("/api/v1/messages/usr-kartik", headers=kh)
    check("existing Kajal<->Kartik chat still readable", msgs.status_code == 200 and len(msgs.json()) > 0)

shutil.rmtree(TMP, ignore_errors=True)
print(f"\n{'ALL PASSED' if not FAILS else f'{len(FAILS)} FAILED: ' + ', '.join(FAILS)}")
sys.exit(1 if FAILS else 0)
