"""
Phase 2 tests: review photos + Paperwork Copilot (no AI).
Runs on a THROWAWAY copy of settlemate.db (real data untouched).

    cd backend
    python tests/test_paperwork_photos.py
"""
import base64
import io
import os
import shutil
import sqlite3
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
TMP = Path(tempfile.mkdtemp(prefix="settlemate-phase2-test-"))
shutil.copy(BACKEND.parent / "settlemate.db", TMP / "test.db")
# These tests start from an empty paperwork library, whatever the real database holds
_con = sqlite3.connect(TMP / "test.db")
for _t in ("rental_checklists", "checklist_templates", "knowledge_faqs", "knowledge_chunks", "knowledge_sources", "knowledge_chunks_fts"):
    try:
        _con.execute(f"DELETE FROM {_t}")
    except sqlite3.OperationalError:
        pass
_con.commit()
_con.close()
os.environ["DATABASE_URL"] = f"sqlite:///{(TMP / 'test.db').as_posix()}"
os.environ["PRIVATE_UPLOAD_DIR"] = str(TMP / "uploads")
sys.path.insert(0, str(BACKEND))

from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402
from app.main import app  # noqa: E402

FAILS = []


def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {str(extra)[:300]}"))
    if not cond:
        FAILS.append(name)


def months_ago(n):
    d = datetime.now(timezone.utc)
    idx = d.year * 12 + d.month - 1 - n
    return f"{idx // 12}-{idx % 12 + 1:02d}"


def db_exec(sql, params=()):
    con = sqlite3.connect(TMP / "test.db")
    con.execute(sql, params)
    con.commit()
    con.close()


def jpeg_with_gps() -> str:
    img = Image.new("RGB", (40, 30), (200, 120, 50))
    exif = Image.Exif()
    exif[0x010F] = "SecretCam"  # Make
    out = io.BytesIO()
    img.save(out, format="JPEG", exif=exif)
    return base64.b64encode(out.getvalue()).decode()


PDF_B64 = base64.b64encode(b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF").decode()

SOURCE_TEXT = """## Section 4 - Rent agreement

Every tenancy agreement entered into after the commencement of this Act shall be in writing and
the landlord and the tenant shall jointly inform the Rent Authority about the agreement within two months.

## Section 11 - Security deposit

The security deposit to be paid by the tenant in advance shall not exceed two months' rent in case of
residential premises. The landlord shall refund the security deposit at the time of taking over vacant
possession of the premises from the tenant, after making due deductions of any liability of the tenant.

## Section 9 - Rent revision

The rent shall be revised between the landlord and the tenant as per the terms of the tenancy agreement.
The landlord shall give a notice in writing to the tenant at least three months before the revised rent
is to be effective.
"""

with TestClient(app) as c:
    def signup(email, role, name):
        r = c.post("/api/v1/auth/signup", json={"email": email, "password": "secret99", "name": name, "role": role})
        assert r.status_code == 200, r.text
        return {"Authorization": f"Bearer {r.json()['access_token']}"}, r.json()["user"]

    def login(email, pw="password123"):
        r = c.post("/api/v1/auth/login", json={"email": email, "password": pw})
        assert r.status_code == 200, r.text
        return {"Authorization": f"Bearer {r.json()['access_token']}"}

    def connect(a_h, b_h, b_id):
        conn = c.post("/api/v1/connections", headers=a_h, json={"to_user_id": b_id}).json()
        if conn["status"] == "pending":
            c.patch(f"/api/v1/connections/{conn['id']}", headers=b_h, json={"status": "accepted"})

    admin_h = login("admin@settlemate.in")
    own_h, owner = signup("p2.owner@test.com", "owner", "Ravi Owner")
    a_h, a = signup("p2.anita@test.com", "relocator", "Anita Sharma")
    x_h, x = signup("p2.stranger@test.com", "relocator", "Stranger X")
    brk_h, brk = signup("p2.broker@test.com", "broker", "Bharat Broker")
    db_exec("UPDATE users SET created_at=? WHERE id=?", ((datetime.now(timezone.utc) - timedelta(days=30)).isoformat(), a["id"]))

    prop = c.post("/api/v1/properties", headers=own_h, json={
        "title": "P2 Test 1BHK", "price_per_month": 15000, "location": "Karol Bagh"}).json()
    connect(a_h, own_h, owner["id"])
    t = c.post("/api/v1/tenancies", headers=own_h, json={
        "property_id": prop["id"], "move_in_month": months_ago(4), "tenant_ids": [a["id"]]}).json()
    t = c.post(f"/api/v1/tenancies/{t['id']}/confirm", headers=a_h).json()
    check("tenancy active", t["status"] == "active", t)

    rv = c.post("/api/v1/reviews", headers=a_h, json={
        "tenancy_id": t["id"], "subject_type": "property", "overall_rating": 4,
        "body": "Bright flat, steady water supply, the owner fixed the geyser within two days."}).json()
    check("review published", rv.get("status") == "published", rv)

    # ================= review photos =================
    print("\n--- review photos ---")
    r = c.post(f"/api/v1/reviews/{rv['id']}/photos", headers=x_h, json={"filename": "a.jpg", "content_base64": jpeg_with_gps()})
    check("stranger can't add a photo to someone's review", r.status_code in (403, 404), r.text)
    r = c.post(f"/api/v1/reviews/{rv['id']}/photos", headers=a_h, json={"filename": "doc.pdf", "content_base64": PDF_B64})
    check("PDF rejected as a review photo", r.status_code == 400, r.text)
    r = c.post(f"/api/v1/reviews/{rv['id']}/photos", headers=a_h, json={"filename": "x.jpg", "content_base64": base64.b64encode(b"not an image").decode()})
    check("non-image bytes rejected", r.status_code == 400, r.text)
    r = c.post(f"/api/v1/reviews/{rv['id']}/photos", headers=a_h, json={"filename": "room.jpg", "content_base64": jpeg_with_gps()})
    check("author uploads a JPG", r.status_code == 201 and len(r.json()["photos"]) == 1, r.text)
    pid = r.json()["photos"][0]["id"]
    check("new photo is pending", r.json()["photos"][0]["status"] == "pending")

    pub = c.get(f"/api/v1/reviews?subject_type=property&subject_id={prop['id']}").json()
    check("pending photo NOT in public review", pub["reviews"][0]["photos"] == [], pub["reviews"][0].get("photos"))
    check("pending photo not public by URL", c.get(f"/api/v1/review-photos/{pid}").status_code == 404)
    check("stranger can't see pending photo", c.get(f"/api/v1/review-photos/{pid}", headers=x_h).status_code == 404)
    r = c.get(f"/api/v1/review-photos/{pid}", headers=a_h)
    check("author can see own pending photo", r.status_code == 200 and r.headers["content-type"] == "image/jpeg", r.status_code)
    stored = Image.open(io.BytesIO(r.content))
    check("EXIF stripped from stored photo", not stored.getexif().get(0x010F), dict(stored.getexif()))
    check("admin can see pending photo", c.get(f"/api/v1/review-photos/{pid}", headers=admin_h).status_code == 200)

    for i in range(2):
        c.post(f"/api/v1/reviews/{rv['id']}/photos", headers=a_h, json={"filename": f"r{i}.jpg", "content_base64": jpeg_with_gps()})
    r = c.post(f"/api/v1/reviews/{rv['id']}/photos", headers=a_h, json={"filename": "r4.jpg", "content_base64": jpeg_with_gps()})
    check("4th photo refused (max 3)", r.status_code == 400, r.text)

    q = c.get("/api/v1/admin/rental/reviews?photos_pending=true", headers=admin_h).json()
    check("admin 'photos to check' queue lists the review", any(x["id"] == rv["id"] for x in q), q)
    ov = c.get("/api/v1/admin/rental/overview", headers=admin_h).json()
    check("overview counts pending photos", ov.get("photos_pending", 0) >= 3, ov)
    check("non-admin can't moderate photos",
          c.post(f"/api/v1/admin/rental/review-photos/{pid}/approve", headers=own_h, json={"reason": "ok"}).status_code == 403)
    r = c.post(f"/api/v1/admin/rental/review-photos/{pid}/approve", headers=admin_h, json={"reason": "Room photo, no personal info"})
    check("admin approves photo", r.status_code == 200, r.text)
    pub = c.get(f"/api/v1/reviews?subject_type=property&subject_id={prop['id']}").json()
    check("approved photo appears on public review", [p["id"] for p in pub["reviews"][0]["photos"]] == [pid], pub["reviews"][0]["photos"])
    r = c.get(f"/api/v1/review-photos/{pid}")
    check("approved photo is public", r.status_code == 200 and "public" in r.headers.get("cache-control", ""), r.headers)
    audit = c.get("/api/v1/admin/audit-logs?limit=50", headers=admin_h).json()
    rows = audit.get("items", audit) if isinstance(audit, dict) else audit
    check("photo approval is audit-logged", any(x.get("action") == "review_photo.approve" for x in rows), str(rows)[:200])

    other = [p["id"] for p in c.get("/api/v1/reviews/mine", headers=a_h).json()[0]["photos"] if p["id"] != pid]
    r = c.post(f"/api/v1/admin/rental/review-photos/{other[0]}/reject", headers=admin_h, json={"reason": "Shows a face"})
    check("admin rejects photo", r.status_code == 200)
    check("rejected photo not public", c.get(f"/api/v1/review-photos/{other[0]}").status_code == 404)
    r = c.delete(f"/api/v1/reviews/{rv['id']}/photos/{other[1]}", headers=a_h)
    check("author deletes a photo", r.status_code == 200 and len(r.json()["photos"]) == 2, r.text)
    check("owner can't delete tenant's photo", c.delete(f"/api/v1/reviews/{rv['id']}/photos/{pid}", headers=own_h).status_code in (403, 404))

    c.post(f"/api/v1/admin/rental/reviews/{rv['id']}/hide", headers=admin_h, json={"reason": "Checking a report"})
    check("photo of a hidden review is not public", c.get(f"/api/v1/review-photos/{pid}").status_code == 404)
    c.post(f"/api/v1/admin/rental/reviews/{rv['id']}/restore", headers=admin_h, json={"reason": "Report unfounded"})
    check("photo public again after restore", c.get(f"/api/v1/review-photos/{pid}").status_code == 200)

    # ================= Paperwork Copilot =================
    print("\n--- paperwork copilot ---")
    j = c.get("/api/v1/paperwork/jurisdictions", headers=a_h).json()
    check("jurisdictions listed with my role", j["my_role"] == "tenant" and any(x["code"] == "DL" for x in j["jurisdictions"]), j)
    check("library starts empty (nothing invented)", all(x["sources"] == 0 and x["faqs"] == 0 for x in j["jurisdictions"]), j)
    s = c.get("/api/v1/paperwork/search?q=security deposit limit&jurisdiction=DL", headers=a_h).json()
    check("empty library -> 'couldn't verify', no answer", s["verified"] is False and not s["faqs"] and not s["passages"] and s["message"], s)
    check("disclaimer always present", "not legal advice" in s["disclaimer"])
    check("search needs login", c.get("/api/v1/paperwork/search?q=deposit&jurisdiction=DL").status_code == 401)
    check("unknown region rejected", c.get("/api/v1/paperwork/search?q=deposit&jurisdiction=ZZ", headers=a_h).status_code == 400)

    check("non-admin can't add sources", c.post("/api/v1/admin/paperwork/sources", headers=own_h, json={}).status_code == 403)
    bad = c.post("/api/v1/admin/paperwork/sources", headers=admin_h, json={
        "title": "Some blog", "jurisdiction_code": "DL", "source_type": "act", "source_url": "http://blog.example"})
    check("non-https / bad URL rejected", bad.status_code == 422, bad.text)
    src = c.post("/api/v1/admin/paperwork/sources", headers=admin_h, json={
        "title": "Model Tenancy Act, 2021 (test copy)", "jurisdiction_code": "IN", "department": "Ministry of Housing and Urban Affairs",
        "source_type": "act", "topics": ["security_deposit", "rent_agreement"], "source_url": "https://mohua.gov.in/test-mta.pdf"}).json()
    check("admin creates draft source", src.get("status") == "draft", src)
    r = c.post(f"/api/v1/admin/paperwork/sources/{src['id']}/submit", headers=admin_h, json={"reason": "ready"})
    check("can't submit a source without text", r.status_code == 400, r.text)
    r = c.post(f"/api/v1/admin/paperwork/sources/{src['id']}/content", headers=admin_h, json={"text": SOURCE_TEXT})
    check("text split into cited passages", r.status_code == 200 and r.json()["passages"] == 3, r.text)
    check("section refs captured", [ch["section_ref"] for ch in r.json()["chunks"]][1] == "Section 11 - Security deposit", r.json()["chunks"])
    r = c.post(f"/api/v1/admin/paperwork/sources/{src['id']}/approve", headers=admin_h, json={"reason": "skip review"})
    check("can't approve a draft without review step", r.status_code == 409, r.text)

    s = c.get("/api/v1/paperwork/search?q=security deposit&jurisdiction=DL", headers=a_h).json()
    check("draft source is never searched", s["verified"] is False, s)

    c.post(f"/api/v1/admin/paperwork/sources/{src['id']}/submit", headers=admin_h, json={"reason": "Copied from the official PDF"})
    r = c.post(f"/api/v1/admin/paperwork/sources/{src['id']}/approve", headers=admin_h, json={"reason": "Checked against mohua.gov.in"})
    check("source approved", r.status_code == 200 and r.json()["status"] == "approved" and r.json()["last_verified_at"], r.text)

    s = c.get("/api/v1/paperwork/search?q=How much security deposit can the owner ask?&jurisdiction=DL", headers=a_h).json()
    check("search finds the deposit passage (national source applies to DL)", s["verified"] and s["passages"]
          and s["passages"][0]["citation"]["section"] == "Section 11 - Security deposit", s)
    check("passage quoted verbatim with link + verified date",
          "two months' rent" in s["passages"][0]["excerpt"] and s["passages"][0]["citation"]["url"].startswith("https://")
          and s["passages"][0]["citation"]["last_verified_at"], s["passages"][0])
    s = c.get("/api/v1/paperwork/search?q=notice before rent increase&jurisdiction=MH", headers=a_h).json()
    check("stemmed match: 'increase/notice' finds rent revision", s["verified"] and any("three months" in p["excerpt"] for p in s["passages"]), s)
    s = c.get("/api/v1/paperwork/search?q=pet policy for dogs&jurisdiction=DL", headers=a_h).json()
    check("unrelated question -> couldn't verify (no guessing)", s["verified"] is False and s["message"], s)

    # FAQs
    faq_body = {"jurisdiction_code": "DL", "audience": "tenant", "topic": "security_deposit",
                "question": "How much security deposit can be asked for a flat?",
                "answer": "Under the Model Tenancy Act, the deposit for a home can't be more than two months' rent. Check whether your state has adopted it.",
                "source_id": src["id"], "source_quote": "made up words that are not in the act", "section_ref": "Section 11"}
    r = c.post("/api/v1/admin/paperwork/faqs", headers=admin_h, json=faq_body)
    check("FAQ with a quote not in the source is refused", r.status_code == 400, r.text)
    faq_body["source_quote"] = "shall not exceed two months' rent in case of residential premises"
    faq = c.post("/api/v1/admin/paperwork/faqs", headers=admin_h, json=faq_body).json()
    check("FAQ draft created", faq.get("status") == "draft", faq)
    s = c.get("/api/v1/paperwork/search?q=security deposit&jurisdiction=DL", headers=a_h).json()
    check("draft FAQ not shown", s["faqs"] == [], s["faqs"])
    c.post(f"/api/v1/admin/paperwork/faqs/{faq['id']}/submit", headers=admin_h, json={"reason": "ready"})
    c.post(f"/api/v1/admin/paperwork/faqs/{faq['id']}/approve", headers=admin_h, json={"reason": "Matches section 11"})
    s = c.get("/api/v1/paperwork/search?q=security deposit&jurisdiction=DL", headers=a_h).json()
    check("approved FAQ shown first with citation + quote", s["faqs"] and s["faqs"][0]["quote"] and s["faqs"][0]["citation"]["title"].startswith("Model Tenancy"), s["faqs"])
    s = c.get("/api/v1/paperwork/search?q=security deposit&jurisdiction=MH", headers=a_h).json()
    check("Delhi FAQ not shown for Maharashtra", s["faqs"] == [], s["faqs"])
    f = c.get("/api/v1/paperwork/faqs?jurisdiction=DL&role=owner", headers=own_h).json()
    check("tenant-only FAQ hidden from owners", f["faqs"] == [], f)

    # Checklists
    tpl = c.post("/api/v1/admin/paperwork/checklist-templates", headers=admin_h, json={
        "jurisdiction_code": "DL", "role": "tenant", "title": "Renting in Delhi: tenant checklist",
        "items": [
            {"key": "written_agreement", "label": "Get the agreement in writing", "source_id": src["id"]},
            {"key": "photos_move_in", "label": "Take dated photos of the flat on move-in day"},
        ]}).json()
    check("checklist template draft", tpl.get("status") == "draft", tpl)
    r = c.get("/api/v1/paperwork/checklist?jurisdiction=DL", headers=a_h).json()
    check("draft checklist not offered", r["template"] is None, r)
    r = c.post(f"/api/v1/admin/paperwork/checklist-templates/{tpl['id']}/approve", headers=admin_h, json={"reason": "Reviewed"})
    check("checklist approved", r.status_code == 200 and r.json()["status"] == "approved", r.text)
    r = c.get("/api/v1/paperwork/checklist?jurisdiction=DL", headers=a_h).json()
    check("tenant gets approved checklist; sourced item cited, tip not",
          r["template"] and r["template"]["items"][0]["citation"] and r["template"]["items"][1]["citation"] is None, r)

    mine = c.post("/api/v1/paperwork/checklists", headers=a_h, json={"template_id": tpl["id"]}).json()
    check("personal checklist created", mine.get("total") == 2 and mine["shared"] is False, mine)
    again = c.post("/api/v1/paperwork/checklists", headers=a_h, json={"template_id": tpl["id"]}).json()
    check("no duplicate personal checklist", again["id"] == mine["id"])
    r = c.put(f"/api/v1/paperwork/checklists/{mine['id']}/items/written_agreement", headers=a_h, json={"done": True}).json()
    check("tick item", r["done"] == 1 and r["items"][0]["done_by"] == "You", r)
    check("stranger can't tick", c.put(f"/api/v1/paperwork/checklists/{mine['id']}/items/written_agreement", headers=x_h, json={"done": False}).status_code == 404)
    check("unknown item 404", c.put(f"/api/v1/paperwork/checklists/{mine['id']}/items/nope", headers=a_h, json={"done": True}).status_code == 404)

    shared = c.post("/api/v1/paperwork/checklists", headers=a_h, json={"template_id": tpl["id"], "tenancy_id": t["id"]}).json()
    check("tenancy-shared checklist created", shared.get("shared") is True, shared)
    check("stranger can't attach to someone's tenancy",
          c.post("/api/v1/paperwork/checklists", headers=x_h, json={"template_id": tpl["id"], "tenancy_id": t["id"]}).status_code == 404)
    r = c.put(f"/api/v1/paperwork/checklists/{shared['id']}/items/photos_move_in", headers=own_h, json={"done": True})
    check("owner on the tenancy can tick the shared checklist", r.status_code == 200 and r.json()["items"][1]["done_by"] == "You", r.text)
    seen = next(x for x in c.get("/api/v1/paperwork/checklists/mine", headers=a_h).json() if x["id"] == shared["id"])
    check("tenant sees who ticked it", seen["items"][1]["done_by"] == "Ravi Owner", seen["items"])
    own_list = c.get("/api/v1/paperwork/checklists/mine", headers=own_h).json()
    check("shared checklist appears for the owner", any(x["id"] == shared["id"] for x in own_list), own_list)
    check("broker not on the tenancy can't see it", not any(x["id"] == shared["id"] for x in c.get("/api/v1/paperwork/checklists/mine", headers=brk_h).json()))
    check("owner can't delete the tenant's shared checklist", c.delete(f"/api/v1/paperwork/checklists/{shared['id']}", headers=own_h).status_code == 403)

    # Outdating a source retires what rests on it
    c.post(f"/api/v1/admin/paperwork/sources/{src['id']}/mark-outdated", headers=admin_h, json={"reason": "Superseded by state rules"})
    s = c.get("/api/v1/paperwork/search?q=security deposit&jurisdiction=DL", headers=a_h).json()
    check("outdated source -> its FAQ and passages disappear", s["verified"] is False and not s["faqs"], s)
    r = c.get("/api/v1/paperwork/checklist?jurisdiction=DL", headers=a_h).json()
    check("checklist item citation dropped when source outdated", r["template"]["items"][0]["citation"] is None, r)

    # Editing an approved source's text sends it back for review
    c.post(f"/api/v1/admin/paperwork/sources/{src['id']}/content", headers=admin_h, json={"text": SOURCE_TEXT + "\n\nExtra paragraph about something else entirely, long enough."})
    st = c.get(f"/api/v1/admin/paperwork/sources/{src['id']}", headers=admin_h).json()
    check("new text -> back to draft, version bumped", st["status"] == "draft" and st["content_version"] == 2, st)
    audit = c.get("/api/v1/admin/audit-logs?limit=100", headers=admin_h).json()
    rows = audit.get("items", audit) if isinstance(audit, dict) else audit
    acts = {x.get("action") for x in rows}
    check("library actions audit-logged", {"knowledge_source.approve", "knowledge_faq.approve", "checklist_template.approve"} <= acts, acts)

print("\n" + ("ALL PASSED" if not FAILS else f"{len(FAILS)} FAILED: {FAILS}"))
shutil.rmtree(TMP, ignore_errors=True)
sys.exit(1 if FAILS else 0)
