"""
Rental Trust Phase 1 tests: tenancies, reviews, responses, disputes, moderation.
Runs on a THROWAWAY copy of settlemate.db (real data untouched).

    cd backend
    python tests/test_rental_trust.py
"""
import os
import shutil
import sqlite3
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
TMP = Path(tempfile.mkdtemp(prefix="settlemate-rental-test-"))
shutil.copy(BACKEND.parent / "settlemate.db", TMP / "test.db")
os.environ["DATABASE_URL"] = f"sqlite:///{(TMP / 'test.db').as_posix()}"
os.environ["PRIVATE_UPLOAD_DIR"] = str(TMP / "uploads")
sys.path.insert(0, str(BACKEND))

from fastapi.testclient import TestClient  # noqa: E402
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
    own_h, owner = signup("rt.owner@test.com", "owner", "Ravi Owner")
    a_h, a = signup("rt.anita@test.com", "relocator", "Anita Sharma")
    b_h, b = signup("rt.bhavna@test.com", "relocator", "Bhavna Rao")
    x_h, x = signup("rt.stranger@test.com", "relocator", "Stranger X")
    brk_h, brk = signup("rt.broker@test.com", "broker", "Bharat Broker")

    prop = c.post("/api/v1/properties", headers=own_h, json={
        "title": "RT Test 2BHK", "price_per_month": 18000, "location": "Karol Bagh, near metro"}).json()
    feed = {p["id"]: p for p in c.get("/api/v1/properties").json()}
    check("new listing auto-mapped to a locality", feed[prop["id"]].get("locality_id") is not None, feed[prop["id"]])

    # ---- tenancy creation rules ----
    r = c.post("/api/v1/tenancies", headers=own_h, json={"property_id": prop["id"], "move_in_month": months_ago(4), "tenant_ids": [a["id"]]})
    check("can't name a tenant without an accepted connection", r.status_code == 400, r.text)
    connect(a_h, own_h, owner["id"])
    connect(b_h, own_h, owner["id"])
    r = c.post("/api/v1/tenancies", headers=x_h, json={"property_id": prop["id"], "move_in_month": months_ago(4)})
    check("stranger can't claim a tenancy without a connection", r.status_code == 400, r.text)
    r = c.post("/api/v1/tenancies", headers=own_h, json={"property_id": prop["id"], "move_in_month": months_ago(-6), "tenant_ids": [a["id"]]})
    check("move-in can't be far in the future", r.status_code == 400, r.text)
    t = c.post("/api/v1/tenancies", headers=own_h, json={
        "property_id": prop["id"], "move_in_month": months_ago(4), "tenant_ids": [a["id"], b["id"]]}).json()
    check("owner proposes tenancy for two flatmates", t.get("status") == "proposed" and len(t["tenants"]) == 2, t)
    check("tenancy snapshot has no street address", "location" not in t["property"] and t["property"]["locality"] == "Karol Bagh", t["property"])
    check("non-participant gets 404", c.get(f"/api/v1/tenancies/{t['id']}", headers=x_h).status_code == 404)
    mine = c.get("/api/v1/tenancies/mine", headers=a_h).json()
    check("tenant sees it needs their confirmation", mine and mine[0]["needs_my_confirmation"] is True, mine)
    t = c.post(f"/api/v1/tenancies/{t['id']}/confirm", headers=a_h).json()
    check("tenant confirmation activates tenancy", t["status"] == "active", t)
    mine_props = {p["id"]: p for p in c.get("/api/v1/properties/mine", headers=own_h).json()}
    check("active tenancy marks listing Occupied", mine_props[prop["id"]]["status"] == "Occupied")
    dup = c.post("/api/v1/tenancies", headers=own_h, json={"property_id": prop["id"], "move_in_month": months_ago(1), "tenant_ids": [a["id"]]})
    check("no duplicate open tenancy for same tenant+listing", dup.status_code == 400, dup.text)
    check("listing with tenancy can't be deleted", c.delete(f"/api/v1/properties/{prop['id']}", headers=own_h).status_code == 409)

    # ---- review eligibility & creation ----
    review_body = "Spacious flat with good light, though water pressure drops in the evenings. Owner fixed issues within a few days."
    r = c.post("/api/v1/reviews", headers=brk_h, json={"tenancy_id": t["id"], "subject_type": "property", "overall_rating": 5, "body": review_body})
    check("non-tenant (broker) can't review", r.status_code == 404, r.text)
    # Make Anita's account old enough to publish immediately; Bhavna stays new (held)
    db_exec("UPDATE users SET created_at=? WHERE id=?", ((datetime.now(timezone.utc) - timedelta(days=30)).isoformat(), a["id"]))
    rv = c.post("/api/v1/reviews", headers=a_h, json={
        "tenancy_id": t["id"], "subject_type": "property", "overall_rating": 4,
        "category_ratings": {"water": 3, "cleanliness": 5}, "body": review_body, "move_in_note": "Smooth handover."})
    check("eligible tenant review publishes", rv.status_code == 201 and rv.json()["status"] == "published", rv.text)
    rv = rv.json()
    check("verified tenancy NOT claimed without ID checks", rv["verified_tenancy"] is False)
    dup = c.post("/api/v1/reviews", headers=a_h, json={"tenancy_id": t["id"], "subject_type": "property", "overall_rating": 2, "body": review_body})
    check("duplicate review for same tenancy rejected", dup.status_code == 409, dup.text)
    bad = c.post("/api/v1/reviews", headers=a_h, json={"tenancy_id": t["id"], "subject_type": "owner", "overall_rating": 4,
                                                       "category_ratings": {"water": 3}, "body": review_body})
    check("category key must match subject type", bad.status_code == 400, bad.text)
    held = c.post("/api/v1/reviews", headers=b_h, json={"tenancy_id": t["id"], "subject_type": "property", "overall_rating": 2, "body": review_body})
    check("new account's review held for moderation", held.status_code == 403 or held.json().get("status") == "pending", held.text)
    # Bhavna hasn't confirmed yet -> not eligible at all
    check("unconfirmed co-tenant can't review", held.status_code == 403, held.text)
    c.post(f"/api/v1/tenancies/{t['id']}/confirm", headers=b_h)
    held = c.post("/api/v1/reviews", headers=b_h, json={"tenancy_id": t["id"], "subject_type": "property", "overall_rating": 2, "body": review_body}).json()
    check("confirmed but new account -> pending", held.get("status") == "pending" and "7 days" in (held.get("hold_reason") or ""), held)
    phone = c.post("/api/v1/reviews", headers=a_h, json={"tenancy_id": t["id"], "subject_type": "owner", "overall_rating": 2,
                                                         "body": "Owner kept calling me on 9876543210 at night, please avoid this place."}).json()
    check("phone number in text -> held", phone.get("status") == "pending" and "phone" in (phone.get("hold_reason") or ""), phone)
    loc = c.post("/api/v1/reviews", headers=a_h, json={"tenancy_id": t["id"], "subject_type": "locality", "overall_rating": 4,
                                                       "category_ratings": {"transport": 5, "noise": 2}, "body": "Metro is close by but the main road is noisy until late at night."}).json()
    check("locality review allowed via tenancy", loc.get("status") == "published", loc)

    # ---- public view: anonymity & summaries ----
    pub = c.get(f"/api/v1/reviews?subject_type=property&subject_id={prop['id']}").json()
    check("public list shows only published", len(pub["reviews"]) == 1, pub)
    item = pub["reviews"][0]
    check("public review is anonymous by default", item["display_name"] == "Anonymous tenant")
    check("public review hides author/tenancy ids", "author_id" not in item and "tenancy_id" not in item and "author" not in item)
    check("property has an average", pub["summary"].get("overall") == 4.0, pub["summary"])
    owner_pub = c.get(f"/api/v1/reviews?subject_type=owner&subject_id={owner['id']}").json()
    check("no score for a person (owner)", "overall" not in owner_pub["summary"], owner_pub["summary"])
    lp = c.get("/api/v1/localities/karol-bagh").json()
    check("locality page shows locality review", lp["summary"]["count"] >= 1, lp)

    # ---- responses & disputes ----
    resp = c.post(f"/api/v1/reviews/{item['id']}/response", headers=own_h, json={"body": "Thanks Anita, we've since added a pressure pump."})
    check("owner can respond publicly", resp.status_code == 201 and resp.json()["response"]["body"].startswith("Thanks"), resp.text)
    check("only one response per review", c.post(f"/api/v1/reviews/{item['id']}/response", headers=own_h, json={"body": "Another reply here"}).status_code == 409)
    check("relocator can't respond", c.post(f"/api/v1/reviews/{item['id']}/response", headers=x_h, json={"body": "I am not the owner"}).status_code == 404)
    d = c.post("/api/v1/reports", headers=own_h, json={"target_type": "review", "target_id": item["id"], "category": "dispute", "details": "Pressure issue was fixed in week one."})
    check("owner can dispute (not delete) a review", d.status_code == 201, d.text)
    check("stranger can't file a dispute", c.post("/api/v1/reports", headers=x_h, json={"target_type": "review", "target_id": item["id"], "category": "dispute"}).status_code == 403)
    check("anyone can report a review", c.post("/api/v1/reports", headers=x_h, json={"target_type": "review", "target_id": item["id"], "category": "fake_review"}).status_code == 201)
    check("author can't report own review", c.post("/api/v1/reports", headers=a_h, json={"target_type": "review", "target_id": item["id"], "category": "abusive"}).status_code == 400)
    check("owner has no endpoint to delete a review", c.delete(f"/api/v1/reviews/{item['id']}", headers=own_h).status_code == 404)

    # ---- edit window & withdraw ----
    e = c.put(f"/api/v1/reviews/{item['id']}", headers=a_h, json={"overall_rating": 5})
    check("author can edit within 14 days", e.status_code == 200 and e.json()["overall_rating"] == 5, e.text)
    db_exec("UPDATE reviews SET edit_deadline=? WHERE id=?", ((datetime.now(timezone.utc) - timedelta(days=1)).isoformat(), item["id"]))
    check("edit closed after 14 days", c.put(f"/api/v1/reviews/{item['id']}", headers=a_h, json={"overall_rating": 1}).status_code == 409)

    # ---- admin moderation ----
    for h, who in ((own_h, "owner"), (a_h, "relocator"), (brk_h, "broker")):
        check(f"{who} gets 403 on rental admin", c.get("/api/v1/admin/rental/overview", headers=h).status_code == 403)
    ov = c.get("/api/v1/admin/rental/overview", headers=admin_h).json()
    check("admin overview counts pending + disputes", ov["reviews_pending"] >= 2 and ov["disputes_open"] >= 1, ov)
    check("moderation needs a reason", c.post(f"/api/v1/admin/rental/reviews/{held['id']}/publish", headers=admin_h, json={"reason": ""}).status_code == 422)
    p = c.post(f"/api/v1/admin/rental/reviews/{held['id']}/publish", headers=admin_h, json={"reason": "Checked: genuine tenant, no personal info"}).json()
    check("admin publishes held review", p["status"] == "published" and p["author"]["email"] == "rt.bhavna@test.com", p)
    h = c.post(f"/api/v1/admin/rental/reviews/{phone['id']}/remove", headers=admin_h, json={"reason": "Contains a phone number"}).json()
    check("admin removes review with personal info", h["status"] == "removed")
    logs = {l["action"] for l in c.get("/api/v1/admin/audit-logs", headers=admin_h).json()}
    check("moderation is audit-logged", {"review.publish", "review.remove"} <= logs, logs)

    # ---- tenancy dispute / verification ----
    dt = c.post(f"/api/v1/tenancies/{t['id']}/dispute", headers=b_h, json={"reason": "Move-in month recorded wrongly"}).json()
    check("participant can dispute tenancy", dt["status"] == "disputed")
    blocked = c.post("/api/v1/reviews", headers=b_h, json={"tenancy_id": t["id"], "subject_type": "locality", "overall_rating": 3, "body": review_body})
    check("no new reviews while tenancy disputed", blocked.status_code == 403, blocked.text)
    rt = c.post(f"/api/v1/admin/rental/tenancies/{t['id']}/reinstate", headers=admin_h, json={"reason": "Dates confirmed with both parties"}).json()
    check("admin reinstates disputed tenancy", rt["status"] == "active", rt)
    v = c.post(f"/api/v1/admin/rental/tenancies/{t['id']}/verify", headers=admin_h, json={"reason": "Rent receipts reviewed"}).json()
    check("admin verifies tenancy", v["admin_verified"] is True)
    pub = c.get(f"/api/v1/reviews?subject_type=property&subject_id={prop['id']}").json()
    check("verified label appears after admin verification", all(r["verified_tenancy"] for r in pub["reviews"]), pub["reviews"])

    # ---- 3-month rule + end of tenancy ----
    prop2 = c.post("/api/v1/properties", headers=own_h, json={"title": "RT Recent Flat", "price_per_month": 15000, "location": "Laxmi Nagar"}).json()
    t2 = c.post("/api/v1/tenancies", headers=a_h, json={"property_id": prop2["id"], "move_in_month": months_ago(1)}).json()
    check("relocator can propose tenancy themselves", t2["status"] == "proposed" and t2["provider_confirmed"] is False, t2)
    t2 = c.post(f"/api/v1/tenancies/{t2['id']}/confirm", headers=own_h).json()
    check("owner confirms tenant-proposed tenancy", t2["status"] == "active")
    early = c.post("/api/v1/reviews", headers=a_h, json={"tenancy_id": t2["id"], "subject_type": "property", "overall_rating": 3, "body": review_body})
    check("can't review before 3 months or move-out", early.status_code == 403 and "3 months" in early.json()["detail"], early.text)
    c.post(f"/api/v1/tenancies/{t2['id']}/end", headers=a_h, json={"move_out_month": months_ago(0)})
    after = c.post("/api/v1/reviews", headers=a_h, json={"tenancy_id": t2["id"], "subject_type": "property", "overall_rating": 3, "body": review_body})
    check("can review after move-out", after.status_code == 201, after.text)
    cancel = c.post(f"/api/v1/admin/rental/tenancies/{t2['id']}/cancel", headers=admin_h, json={"reason": "Tenancy found to be invalid"}).json()
    check("admin cancel hides dependent reviews", cancel["status"] == "cancelled" and c.get(f"/api/v1/reviews?subject_type=property&subject_id={prop2['id']}").json()["summary"]["count"] == 0)
    w = c.delete(f"/api/v1/reviews/{loc['id']}", headers=a_h).json()
    check("author can withdraw own review", w["status"] == "withdrawn")

    # ---- regression: existing chat untouched ----
    kh = login("jhakajal2004@gmail.com")
    check("existing Kajal<->Kartik chat still readable", c.get("/api/v1/messages/usr-kartik", headers=kh).status_code == 200)

shutil.rmtree(TMP, ignore_errors=True)
print(f"\n{'ALL PASSED' if not FAILS else f'{len(FAILS)} FAILED: ' + ', '.join(FAILS)}")
sys.exit(1 if FAILS else 0)
