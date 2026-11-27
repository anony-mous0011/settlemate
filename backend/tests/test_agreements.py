"""
AI agreement assistant tests. Gemini is replaced by a fake, so no API key or network is needed.
Runs on a THROWAWAY copy of settlemate.db.

    cd backend
    python tests/test_agreements.py
"""
import base64
import os
import shutil
import sqlite3
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
TMP = Path(tempfile.mkdtemp(prefix="settlemate-agreements-test-"))
shutil.copy(BACKEND.parent / "settlemate.db", TMP / "test.db")
os.environ["DATABASE_URL"] = f"sqlite:///{(TMP / 'test.db').as_posix()}"
os.environ["PRIVATE_UPLOAD_DIR"] = str(TMP / "uploads")
sys.path.insert(0, str(BACKEND))

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app.services import ai  # noqa: E402

FAILS = []
CALLS = []


def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  -> {str(extra)[:300]}"))
    if not cond:
        FAILS.append(name)


# ---- fake Gemini ----
KEY = {"on": False}
ai._key = lambda: "fake-key" if KEY["on"] else None


def fake_json(system, contents, max_tokens=6000):
    CALLS.append(("json", system, contents))
    if "DRAFT" in system or "prepare" in system.lower() and "draft" in system.lower():
        if "revised_draft" in system:
            return {"reply": "Changed the notice period to 2 months.", "revised_draft": "DRAFT FOR DISCUSSION\n" + "1. Notice: 2 months.\n" * 30}
        return {"title": "Rent Agreement – 1BHK", "draft": "DRAFT FOR DISCUSSION – not legal advice.\n" + "1. Clause text.\n" * 40,
                "blanks_to_fill": ["Owner's address"], "points_to_check": ["Stamp duty for Delhi"]}
    if "revised_draft" in system:
        return {"reply": "Changed the notice period to 2 months.", "revised_draft": "DRAFT FOR DISCUSSION\n" + "1. Notice: 2 months.\n" * 30}
    return {"is_rent_agreement": True, "document_type": "11-month leave and licence agreement",
            "summary": "A standard agreement. Tenant Aadhaar 1234 5678 9012 is written in it.",
            "key_terms": [{"label": "Monthly rent", "value": "₹16,000"}],
            "clauses": [{"title": "Deposit", "plain_english": "Two months' rent.", "attention": "check", "note": "Ask about deductions."}],
            "questions_to_ask": ["Who pays for painting?"], "missing_items": ["Inventory list"],
            "parties": {"owner_names": ["Ravi Owner"], "tenant_names": ["Anita Sharma"]}, "area": "Karol Bagh, Delhi",
            "start_date": "1 Jul 2026", "end_date": "31 May 2027"}


def fake_text(system, contents, want_json=False, max_tokens=4096):
    CALLS.append(("text", system, contents))
    return ai.redact("Clause 4 says the deposit is refundable. Your PAN ABCDE1234F is not needed here.")


ai.generate_json = fake_json
ai.generate = fake_text

PDF_B64 = base64.b64encode(b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF").decode()


def months_ago(n):
    d = datetime.now(timezone.utc)
    idx = d.year * 12 + d.month - 1 - n
    return f"{idx // 12}-{idx % 12 + 1:02d}"


with TestClient(app) as c:
    def signup(email, role, name):
        r = c.post("/api/v1/auth/signup", json={"email": email, "password": "secret99", "name": name, "role": role})
        assert r.status_code == 200, r.text
        return {"Authorization": f"Bearer {r.json()['access_token']}"}, r.json()["user"]

    admin_h = {"Authorization": "Bearer " + c.post("/api/v1/auth/login", json={"email": "admin@settlemate.in", "password": "password123"}).json()["access_token"]}
    own_h, owner = signup("ag.owner@test.com", "owner", "Ravi Owner")
    a_h, a = signup("ag.anita@test.com", "relocator", "Anita Sharma")
    x_h, x = signup("ag.stranger@test.com", "relocator", "Stranger X")

    # ---- disabled without a key ----
    s = c.get("/api/v1/agreements/status", headers=a_h).json()
    check("assistant reports disabled without a key", s["enabled"] is False, s)
    r = c.post("/api/v1/agreements/reviews", headers=a_h, json={"filename": "a.pdf", "content_base64": PDF_B64, "consent": True})
    check("review refused (503) without a key", r.status_code == 503, r.text)
    KEY["on"] = True
    check("needs login", c.get("/api/v1/agreements/status").status_code == 401)

    # ---- review ----
    r = c.post("/api/v1/agreements/reviews", headers=a_h, json={"filename": "a.pdf", "content_base64": PDF_B64, "consent": False})
    check("consent is required", r.status_code == 400, r.text)
    check("nothing sent to the AI without consent", len(CALLS) == 0, CALLS)
    r = c.post("/api/v1/agreements/reviews", headers=a_h, json={"filename": "a.txt", "content_base64": base64.b64encode(b"hello").decode(), "consent": True})
    check("non-PDF/image rejected", r.status_code == 400, r.text)
    r = c.post("/api/v1/agreements/reviews", headers=a_h, json={"filename": "agreement.pdf", "content_base64": PDF_B64, "jurisdiction": "DL", "consent": True})
    check("review created", r.status_code == 201 and r.json()["analysis"]["clauses"], r.text)
    rv = r.json()
    check("file sent to the AI inline", any("inline_data" in p for p in CALLS[-1][2][0]["parts"]), CALLS[-1][2])
    check("prompt forbids legal-validity claims and invented law",
          "Never say an agreement is legally valid" in CALLS[-1][1] and "REFERENCE SOURCES" in CALLS[-1][1], CALLS[-1][1][:300])
    check("auto-delete date set", rv["delete_after"] is not None)
    check("disclaimer returned", "not legal advice" in rv["disclaimer"])
    check("stranger can't read it", c.get(f"/api/v1/agreements/{rv['id']}", headers=x_h).status_code == 404)
    check("stranger can't open the file", c.get(f"/api/v1/agreements/{rv['id']}/file", headers=x_h).status_code == 404)
    check("admin can't open an unshared file", c.get(f"/api/v1/agreements/{rv['id']}/file", headers=admin_h).status_code == 404)
    f = c.get(f"/api/v1/agreements/{rv['id']}/file", headers=a_h)
    check("owner of the upload can open it", f.status_code == 200 and f.headers["content-type"] == "application/pdf", f.status_code)

    r = c.post(f"/api/v1/agreements/{rv['id']}/messages", headers=a_h, json={"text": "Is my deposit refundable?"})
    check("follow-up question answered", r.status_code == 200 and len(r.json()["messages"]) == 2, r.text)
    check("ID numbers redacted from answers", "ABCDE1234F" not in r.json()["messages"][1]["text"] and "[ID number removed]" in r.json()["messages"][1]["text"],
          r.json()["messages"][1]["text"])
    check("Aadhaar redaction helper works", "1234 5678 9012" not in ai.redact("Aadhaar 1234 5678 9012"))
    check("questions-left counter", r.json()["turns_left"] == 29, r.json()["turns_left"])

    # ---- tenancy evidence ----
    c.post("/api/v1/connections", headers=a_h, json={"to_user_id": owner["id"]})
    conn = [x_ for x_ in c.get("/api/v1/connections", headers=own_h).json() if x_["status"] == "pending"]
    for cn in conn:
        c.patch(f"/api/v1/connections/{cn['id']}", headers=own_h, json={"status": "accepted"})
    prop = c.post("/api/v1/properties", headers=own_h, json={"title": "AG 1BHK", "price_per_month": 16000, "location": "Karol Bagh"}).json()
    t = c.post("/api/v1/tenancies", headers=own_h, json={"property_id": prop["id"], "move_in_month": months_ago(4), "tenant_ids": [a["id"]]}).json()
    t = c.post(f"/api/v1/tenancies/{t['id']}/confirm", headers=a_h).json()
    check("tenancy active", t.get("status") == "active", t)
    check("stranger can't attach evidence to someone's tenancy",
          c.post(f"/api/v1/agreements/{rv['id']}/evidence", headers=x_h, json={"tenancy_id": t["id"]}).status_code == 404)
    r = c.post(f"/api/v1/agreements/{rv['id']}/evidence", headers=a_h, json={"tenancy_id": t["id"]})
    check("tenant shares agreement as evidence", r.status_code == 200 and r.json()["shared_with_admin_at"] and r.json()["delete_after"] is None, r.text)
    mine = [x_ for x_ in c.get("/api/v1/tenancies/mine", headers=a_h).json() if x_["id"] == t["id"]][0]
    check("tenancy shows my evidence", mine["my_evidence"] and mine["my_evidence"]["id"] == rv["id"], mine.get("my_evidence"))
    adm = [x_ for x_ in c.get("/api/v1/admin/rental/tenancies", headers=admin_h).json() if x_["id"] == t["id"]][0]
    check("admin sees evidence with extracted names", adm["evidence"] and adm["evidence"][0]["extracted"]["parties"]["tenant_names"] == ["Anita Sharma"]
          and adm["evidence"][0]["uploaded_by_name"] == "Anita Sharma", adm.get("evidence"))
    check("admin can open shared evidence", c.get(f"/api/v1/agreements/{rv['id']}/file", headers=admin_h).status_code == 200)
    check("owner on the tenancy still can't open the tenant's file", c.get(f"/api/v1/agreements/{rv['id']}/file", headers=own_h).status_code == 404)
    r = c.post(f"/api/v1/admin/rental/tenancies/{t['id']}/verify", headers=admin_h, json={"reason": "Agreement matches tenancy"})
    check("admin verifies tenancy", r.status_code == 200 and r.json()["admin_verified"], r.text)
    rv2 = c.get(f"/api/v1/agreements/{rv['id']}", headers=a_h).json()
    check("evidence scheduled for deletion after decision", rv2["delete_after"] is not None and rv2["tenancy_verified"], rv2)

    # ---- drafts ----
    r = c.post("/api/v1/agreements/drafts", headers=own_h, json={
        "jurisdiction": "DL", "owner_name": "Ravi Owner", "tenant_names": ["Anita Sharma"], "property_address": "12 Example Road, Karol Bagh",
        "monthly_rent": 16000, "security_deposit": 32000, "start_date": "2026-12-01", "duration_months": 11})
    check("owner creates a draft", r.status_code == 201 and "DRAFT FOR DISCUSSION" in r.json()["draft_text"], r.text)
    d = r.json()
    check("bad region rejected", c.post("/api/v1/agreements/drafts", headers=own_h, json={**{
        "owner_name": "R", "tenant_names": ["A"], "property_address": "x"}, "jurisdiction": "ZZ"}).status_code in (400, 422))
    r = c.post(f"/api/v1/agreements/{d['id']}/messages", headers=own_h, json={"text": "Make the notice period 2 months"})
    check("draft revised through chat", r.status_code == 200 and "2 months" in r.json()["draft_text"] and r.json()["messages"][-1]["revised"], r.text)
    r = c.put(f"/api/v1/agreements/{d['id']}/draft", headers=own_h, json={"draft_text": "My own edited draft. " * 10})
    check("draft edited by hand", r.status_code == 200 and r.json()["draft_text"].startswith("My own edited draft"), r.text)
    check("can't hand-edit a review", c.put(f"/api/v1/agreements/{rv['id']}/draft", headers=a_h, json={"draft_text": "x" * 60}).status_code == 400)

    # ---- retention ----
    r = c.post("/api/v1/agreements/reviews", headers=x_h, json={"filename": "old.pdf", "content_base64": PDF_B64, "consent": True}).json()
    con = sqlite3.connect(TMP / "test.db")
    con.execute("UPDATE agreement_cases SET delete_after=? WHERE id=?", ((datetime.now(timezone.utc) - timedelta(days=1)).isoformat(), r["id"]))
    con.commit(); con.close()
    lst = c.get("/api/v1/agreements/mine", headers=x_h).json()
    check("expired agreement purged automatically", all(x_["id"] != r["id"] for x_ in lst), lst)
    check("purged file is gone from disk", not any((TMP / "uploads" / "agreements" / x["id"]).glob("*")) if (TMP / "uploads" / "agreements" / x["id"]).exists() else True)
    r = c.delete(f"/api/v1/agreements/{d['id']}", headers=own_h)
    check("user deletes their draft", r.status_code == 200 and c.get(f"/api/v1/agreements/{d['id']}", headers=own_h).status_code == 404)

print("\n" + ("ALL PASSED" if not FAILS else f"{len(FAILS)} FAILED: {FAILS}"))
shutil.rmtree(TMP, ignore_errors=True)
sys.exit(1 if FAILS else 0)
