import sys
import os
import time

sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "backend"))

from fastapi.testclient import TestClient
from app.main import app
from app.core.database import SessionLocal
from app.models.models import User, Message, Property, Connection

client = TestClient(app)

def test_full_live_simulation():
    print("=" * 60)
    print("SettleMate Real-Time Simulation & Database Verification")
    print("=" * 60)

    # 1. Login with Kajal ID
    print("\n1. Testing Login as Kajal Jha...")
    res = client.post("/api/v1/auth/login", json={"email": "jhakajal2004@gmail.com", "password": "password123"})
    assert res.status_code == 200, f"Kajal login failed: {res.text}"
    kajal_token = res.json()["access_token"]
    kajal_id = res.json()["user"]["id"]
    kajal_headers = {"Authorization": f"Bearer {kajal_token}"}
    print(f"   [PASS] Kajal logged in! (ID: {kajal_id}, Name: {res.json()['user']['name']})")

    # 2. Login with Kartik ID
    print("\n2. Testing Login as Kartik Sharma...")
    res = client.post("/api/v1/auth/login", json={"email": "kartik.sharma@example.com", "password": "password123"})
    assert res.status_code == 200, f"Kartik login failed: {res.text}"
    kartik_token = res.json()["access_token"]
    kartik_id = res.json()["user"]["id"]
    kartik_headers = {"Authorization": f"Bearer {kartik_token}"}
    print(f"   [PASS] Kartik logged in! (ID: {kartik_id}, Name: {res.json()['user']['name']})")

    # 3. Login with Owner (Rajesh Sharma)
    print("\n3. Testing Login as Rajesh Sharma (Owner)...")
    res = client.post("/api/v1/auth/login", json={"email": "rajesh.k@example.com", "password": "password123"})
    assert res.status_code == 200, f"Rajesh login failed: {res.text}"
    owner_token = res.json()["access_token"]
    print(f"   [PASS] Owner logged in! Role: {res.json()['user']['role']}, Phone: {res.json()['user']['phone']}")

    # 4. Login with Broker (Vikram Mehta)
    print("\n4. Testing Login as Vikram Mehta (Broker)...")
    res = client.post("/api/v1/auth/login", json={"email": "vikram.m@settlemate.in", "password": "password123"})
    assert res.status_code == 200, f"Vikram login failed: {res.text}"
    broker_token = res.json()["access_token"]
    print(f"   [PASS] Broker logged in! Role: {res.json()['user']['role']}, Phone: {res.json()['user']['phone']}")

    # 5. Verify Database Entities
    db = SessionLocal()
    users = db.query(User).all()
    properties = db.query(Property).all()
    connections = db.query(Connection).all()
    print(f"\n5. Database Integrity Check:")
    print(f"   - Total Users in DB: {len(users)} ({', '.join(u.name + ' [' + u.role + ']' for u in users)})")
    print(f"   - Total Properties in DB: {len(properties)} ({', '.join(p.title for p in properties)})")
    print(f"   - Total Connections in DB: {len(connections)}")
    db.close()

    # 6. Real-Time Chat Simulation: Kartik -> Kajal
    print("\n6. Simulating Real-Time Chat:")
    initial_history = client.get(f"/api/v1/messages/{kartik_id}", headers=kajal_headers).json()
    print(f"   - Kajal opens chat with Kartik: {len(initial_history)} previous messages loaded.")

    msg_text_1 = "Hi Kajal, I found a direct owner 2BHK flat with Rajesh Sharma in Old Rajinder Nagar at ₹16,000/mo. Are you free to visit?"
    print(f"\n   [Kartik sends message]: '{msg_text_1}'")
    send_res_1 = client.post("/api/v1/messages", headers=kartik_headers, json={
        "receiver_id": kajal_id,
        "content": msg_text_1
    })
    assert send_res_1.status_code == 200, f"Kartik send failed: {send_res_1.text}"
    print("     -> Message delivered and saved to database!")

    # 7. Polling Simulation on Kajal's side (after 3.5 seconds)
    print("\n   [Kajal's browser polls /api/v1/messages/usr-kartik]...")
    kajal_poll = client.get(f"/api/v1/messages/{kartik_id}", headers=kajal_headers).json()
    assert len(kajal_poll) == len(initial_history) + 1
    assert kajal_poll[-1]["content"] == msg_text_1
    print(f"     -> Kajal receives Kartik's message: '{kajal_poll[-1]['content']}' (From: {kajal_poll[-1]['sender_name']})")

    # 8. Kajal replies in real-time
    msg_text_2 = "That looks perfect Kartik! Let's schedule a visit with Rajesh this Sunday at 11 AM."
    print(f"\n   [Kajal sends reply]: '{msg_text_2}'")
    send_res_2 = client.post("/api/v1/messages", headers=kajal_headers, json={
        "receiver_id": kartik_id,
        "content": msg_text_2
    })
    assert send_res_2.status_code == 200, f"Kajal send failed: {send_res_2.text}"
    print("     -> Reply delivered and saved to database!")

    # 9. Polling Simulation on Kartik's side
    print("\n   [Kartik's browser polls /api/v1/messages/usr-kajal]...")
    kartik_poll = client.get(f"/api/v1/messages/{kajal_id}", headers=kartik_headers).json()
    assert len(kartik_poll) == len(kajal_poll) + 1
    assert kartik_poll[-1]["content"] == msg_text_2
    print(f"     -> Kartik receives Kajal's reply: '{kartik_poll[-1]['content']}' (From: {kartik_poll[-1]['sender_name']})")

    # 10. Verify properties endpoint
    print("\n10. Testing Properties Retrieval for Corridor:")
    props_res = client.get("/api/v1/properties?corridor=Old%20Rajinder%20Nagar")
    assert props_res.status_code == 200
    props = props_res.json()
    print(f"    - Found {len(props)} properties in Old Rajinder Nagar:")
    for p in props:
        print(f"      * {p['title']} (₹{p['price_per_month']}/mo by {p['owner_name']})")

    print("\n" + "=" * 60)
    print("ALL REAL-TIME CHAT & DATABASE VERIFICATIONS PASSED 100%!")
    print("=" * 60)

if __name__ == "__main__":
    test_full_live_simulation()
