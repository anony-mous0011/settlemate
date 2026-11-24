import sys
import os
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_api():
    print("Testing /api/v1/health...")
    res = client.get("/api/v1/health")
    assert res.status_code == 200, res.text
    print("  Health: OK")

    print("Testing /api/v1/auth/login as Kajal...")
    res = client.post("/api/v1/auth/login", json={"email": "jhakajal2004@gmail.com", "password": "password123"})
    assert res.status_code == 200, res.text
    kajal_data = res.json()
    kajal_token = kajal_data["access_token"]
    kajal_id = kajal_data["user"]["id"]
    kajal_headers = {"Authorization": f"Bearer {kajal_token}"}
    print(f"  Kajal login: OK (user_id={kajal_id})")

    print("Testing /api/v1/auth/me...")
    res = client.get("/api/v1/auth/me", headers=kajal_headers)
    assert res.status_code == 200, res.text
    assert res.json()["name"] == "Kajal Jha"
    print("  Me: OK")

    print("Testing /api/v1/matches for Kajal...")
    res = client.get("/api/v1/matches", headers=kajal_headers)
    assert res.status_code == 200, res.text
    matches = res.json()
    print(f"  Matches found: {len(matches)}")
    for m in matches:
        print(f"    - {m['name']} ({m['occupation']}): {m['match_percentage']}% match")
        print(f"      Reasons: {m['match_reasons']}")
        print(f"      Phone visible: {m['phone']} (should be None if not accepted)")
        assert m['phone'] is None, "Phone should be hidden before accepted connection!"

    print("Testing /api/v1/auth/login as Kartik...")
    res = client.post("/api/v1/auth/login", json={"email": "kartik.sharma@example.com", "password": "password123"})
    assert res.status_code == 200, res.text
    kartik_data = res.json()
    kartik_token = kartik_data["access_token"]
    kartik_id = kartik_data["user"]["id"]
    kartik_headers = {"Authorization": f"Bearer {kartik_token}"}
    print(f"  Kartik login: OK (user_id={kartik_id})")

    print("Testing POST /api/v1/connections (Kajal -> Kartik)...")
    res = client.post(
        "/api/v1/connections",
        headers=kajal_headers,
        json={"to_user_id": kartik_id, "note": "Hi Kartik! Let's connect for flat hunting in Old Rajinder Nagar."}
    )
    assert res.status_code == 200, res.text
    conn = res.json()
    conn_id = conn["id"]
    assert conn["status"] == "pending"
    print(f"  Connection request sent: ID={conn_id}, Status={conn['status']}")

    print("Testing Kartik cannot be accepted by Kajal (recipient check)...")
    res = client.patch(f"/api/v1/connections/{conn_id}", headers=kajal_headers, json={"status": "accepted"})
    assert res.status_code == 403, "Sender should not be able to accept their own request"
    print("  Forbidden check: OK")

    print("Testing PATCH /api/v1/connections/{id} as Kartik (accept)...")
    res = client.patch(f"/api/v1/connections/{conn_id}", headers=kartik_headers, json={"status": "accepted"})
    assert res.status_code == 200, res.text
    assert res.json()["status"] == "accepted"
    print("  Connection accepted: OK")

    print("Testing phone number disclosure after acceptance...")
    res = client.get("/api/v1/matches", headers=kajal_headers)
    assert res.status_code == 200
    for m in res.json():
        if m["id"] == kartik_id:
            assert m["phone"] is not None, "Kartik's phone should now be visible to Kajal!"
            print(f"  Kartik's phone is now disclosed to Kajal: {m['phone']}")
        if m["id"] == "usr-sakshi":
            assert m["phone"] is None, "Sakshi's phone must remain private!"

    print("Testing POST /api/v1/messages (Kajal -> Kartik)...")
    res = client.post(
        "/api/v1/messages",
        headers=kajal_headers,
        json={"receiver_id": kartik_id, "content": "Hey Kartik, great to connect!"}
    )
    assert res.status_code == 200, res.text
    print(f"  Sent message: {res.json()['content']}")

    print("Testing POST /api/v1/messages (Kartik -> Kajal)...")
    res = client.post(
        "/api/v1/messages",
        headers=kartik_headers,
        json={"receiver_id": kajal_id, "content": "Hey Kajal, happy to team up! When are you planning to visit flats?"}
    )
    assert res.status_code == 200, res.text
    print(f"  Reply message: {res.json()['content']}")

    print("Testing GET /api/v1/messages/{user_id}...")
    res = client.get(f"/api/v1/messages/{kartik_id}", headers=kajal_headers)
    assert res.status_code == 200, res.text
    msgs = res.json()
    assert len(msgs) == 2
    print(f"  Fetched {len(msgs)} chat messages successfully.")

    print("\nALL BACKEND API TESTS PASSED!")

if __name__ == "__main__":
    test_api()
