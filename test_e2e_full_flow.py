import sys
import os
import uuid

# Add backend directory to sys.path
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "backend"))

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def api(method: str, path: str, token: str = None, data: dict = None):
    headers = {}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    
    url = f"/api/v1{path}"
    if method == "GET":
        res = client.get(url, headers=headers)
    elif method == "POST":
        res = client.post(url, headers=headers, json=data)
    elif method == "PUT":
        res = client.put(url, headers=headers, json=data)
    elif method == "PATCH":
        res = client.patch(url, headers=headers, json=data)
    else:
        raise ValueError(f"Unsupported method {method}")
    
    return res.status_code, res.json()

def run_tests():
    print("========================================")
    print("SettleMate End-to-End API Flow Test")
    print("========================================")

    # 1. Signup Flow
    test_email = f"tester_{uuid.uuid4().hex[:6]}@example.com"
    print(f"\n1. Testing Signup (new user: {test_email})...")
    status, signup_res = api("POST", "/auth/signup", data={
        "email": test_email,
        "password": "securepassword123",
        "name": "Arjun Patel",
        "role": "relocator",
        "phone": "+91 91234 56789"
    })
    assert status == 200, f"Signup failed: {signup_res}"
    user_token = signup_res["access_token"]
    user_id = signup_res["user"]["id"]
    print(f"   [PASS] Signup successful! ID={user_id}")
    print(f"   [SECURITY CHECK] password_hash present in response: {'password_hash' in signup_res['user']}")
    assert "password_hash" not in signup_res["user"]

    # 2. Login Flow
    print("\n2. Testing Login...")
    status, login_res = api("POST", "/auth/login", data={
        "email": test_email,
        "password": "securepassword123"
    })
    assert status == 200, f"Login failed: {login_res}"
    print("   [PASS] Login successful! Token received.")

    # 3. GET /auth/me
    print("\n3. Testing GET /auth/me...")
    status, me_res = api("GET", "/auth/me", token=user_token)
    assert status == 200 and me_res["email"] == test_email
    print(f"   [PASS] Authenticated user session verified for {me_res['name']}.")

    # 4. Onboarding Move Preferences Flow (PUT & GET)
    print("\n4. Testing Onboarding Move Preferences (PUT & GET)...")
    status, pref_res = api("PUT", "/me/move-preferences", token=user_token, data={
        "city": "Delhi NCR",
        "corridor": "Old Rajinder Nagar",
        "budget_min": 12000,
        "budget_max": 18000,
        "move_in_month": "Dec 2026",
        "habits": {
            "food": "Vegetarian kitchen",
            "schedule": "Early riser",
            "cleanliness": "Quiet & studious"
        }
    })
    assert status == 200, f"Update move prefs failed: {pref_res}"
    print(f"   [PASS] Move preferences saved: {pref_res['corridor']} ({pref_res['move_in_month']}).")

    status, get_pref_res = api("GET", "/me/move-preferences", token=user_token)
    assert status == 200 and get_pref_res["corridor"] == "Old Rajinder Nagar"
    print("   [PASS] Move preferences retrieved successfully.")

    # 5. Profile Extended Flow (PUT & GET)
    print("\n5. Testing Profile Update & Retrieval...")
    status, prof_res = api("PUT", "/me/profile", token=user_token, data={
        "bio": "Civil services aspirant preparing diligently in Old Rajinder Nagar.",
        "occupation": "UPSC Aspirant",
        "age": 22,
        "gender": "Male",
        "reason": "UPSC Coaching",
        "roommate_preferences": {
            "roommateGenderPref": "Same gender only",
            "roommateVibe": "Quiet & studious (focus hours respected)",
            "smokingDrinkingTolerance": "Strictly no"
        },
        "housing_preferences": {
            "houseFormat": "Private room in 2BHK/3BHK shared flat",
            "leaseLength": "11+ months"
        },
        "amenities": {
            "comfort": ["Air Conditioning (AC)"],
            "utilities": ["High-speed Wi-Fi", "Power backup"]
        }
    })
    assert status == 200, f"Profile update failed: {prof_res}"
    print(f"   [PASS] Profile updated: {prof_res['occupation']}, Age {prof_res['age']}.")

    status, get_prof_res = api("GET", "/me/profile", token=user_token)
    assert status == 200 and get_prof_res["bio"] == prof_res["bio"]
    print("   [PASS] Profile retrieved successfully.")

    # 6. Matches Flow
    print("\n6. Testing Matches Discovery & Privacy Rule...")
    status, matches = api("GET", "/matches", token=user_token)
    assert status == 200, f"Get matches failed: {matches}"
    print(f"   [PASS] Found {len(matches)} matching relocators in Old Rajinder Nagar:")
    for m in matches:
        print(f"     - {m['name']} ({m['occupation']}): {m['match_percentage']}% match")
        print(f"       Reasons: {m['match_reasons']}")
        print(f"       Phone visible: {m['phone']}")
        assert m['phone'] is None, "Phone number must be hidden before connection is accepted!"
    print("   [PRIVACY ENFORCED] All phone numbers concealed before mutual acceptance.")

    # 7. Demo Users Connection & Messaging Flow
    print("\n7. Testing Demo User Flow (Kajal Jha & Kartik Sharma)...")
    # Login Kajal
    _, kajal_login = api("POST", "/auth/login", data={"email": "jhakajal2004@gmail.com", "password": "password123"})
    kajal_token = kajal_login["access_token"]
    kajal_id = kajal_login["user"]["id"]

    # Login Kartik
    _, kartik_login = api("POST", "/auth/login", data={"email": "kartik.sharma@example.com", "password": "password123"})
    kartik_token = kartik_login["access_token"]
    kartik_id = kartik_login["user"]["id"]

    # Kajal sends connection to Kartik
    print("   a) Kajal sends connection request to Kartik...")
    status, send_res = api("POST", "/connections", token=kajal_token, data={
        "to_user_id": kartik_id,
        "note": "Hi Kartik, let's team up for flat hunting in Old Rajinder Nagar!"
    })
    assert status == 200, f"Send connection failed: {send_res}"
    conn_id = send_res["id"]
    print(f"      Connection created with ID={conn_id}, Status={send_res['status']}")

    # Verification: Kajal cannot accept her own request
    status, err_res = api("PATCH", f"/connections/{conn_id}", token=kajal_token, data={"status": "accepted"})
    assert status == 403, "Sender should not be able to accept own request"
    print("      [SECURITY CHECK PASS] Sender forbidden from accepting their own request (403).")

    # Kartik accepts the request
    print("   b) Kartik accepts connection request...")
    status, accept_res = api("PATCH", f"/connections/{conn_id}", token=kartik_token, data={"status": "accepted"})
    assert status == 200 and accept_res["status"] == "accepted", f"Accept failed: {accept_res}"
    print("      [PASS] Request accepted by recipient!")

    # Privacy Check: Phone numbers now visible to each other
    status, kajal_matches = api("GET", "/matches", token=kajal_token)
    kartik_in_kajal_view = next((m for m in kajal_matches if m["id"] == kartik_id), None)
    assert kartik_in_kajal_view and kartik_in_kajal_view["phone"] is not None
    print(f"      [PHONE DISCLOSED UPON MUTUAL CONSENT] Kartik's phone to Kajal: {kartik_in_kajal_view['phone']}")

    # 8. Direct Messaging Flow
    print("\n8. Testing Mutual Direct Messaging...")
    # Kajal sends message
    status, msg1 = api("POST", "/messages", token=kajal_token, data={
        "receiver_id": kartik_id,
        "content": "Hey Kartik! Are you free this weekend to visit flats near Karol Bagh metro?"
    })
    assert status == 200, f"Message 1 failed: {msg1}"
    print(f"   [PASS] Kajal sent message: '{msg1['content']}'")

    # Kartik sends reply
    status, msg2 = api("POST", "/messages", token=kartik_token, data={
        "receiver_id": kajal_id,
        "content": "Hey Kajal, yes Saturday afternoon works perfectly for me!"
    })
    assert status == 200, f"Message 2 failed: {msg2}"
    print(f"   [PASS] Kartik replied: '{msg2['content']}'")

    # Fetch conversation history
    status, history = api("GET", f"/messages/{kartik_id}", token=kajal_token)
    assert status == 200 and len(history) >= 2
    print(f"   [PASS] Fetched conversation history: {len(history)} messages found.")

    print("\n========================================")
    print("ALL END-TO-END FLOW TESTS COMPLETED WITH 100% SUCCESS!")
    print("========================================")

if __name__ == "__main__":
    run_tests()
