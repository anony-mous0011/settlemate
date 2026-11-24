"""
SettleMate Seed Script
Creates demo users with matching move preferences and profiles
Usage: python seed.py
"""

import sys
import os
from sqlalchemy.orm import Session

# Add current dir to pythonpath
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.core.database import SessionLocal, Base, engine
from app.core.security import hash_password
from app.models.models import User, MovePreference, DetailedProfile, Connection, Message, Property

def seed():
    print("Creating tables if they don't exist...")
    Base.metadata.create_all(bind=engine)
    db: Session = SessionLocal()

    try:
        print("Seeding demo users...")

        # 1. Kajal Jha
        kajal_email = "jhakajal2004@gmail.com"
        kajal = db.query(User).filter(User.email == kajal_email).first()
        if not kajal:
            kajal = User(
                id="usr-kajal",
                email=kajal_email,
                password_hash=hash_password("password123"),
                name="Kajal Jha",
                role="relocator",
                phone="+91 98765 12345"
            )
            db.add(kajal)
            db.flush()
            print("  + Created Kajal Jha")
        else:
            kajal.password_hash = hash_password("password123")
            kajal.phone = "+91 98765 12345"
            print("  ~ Updated Kajal Jha")

        # Kajal Move Preferences
        k_pref = db.query(MovePreference).filter(MovePreference.user_id == kajal.id).first()
        if not k_pref:
            k_pref = MovePreference(
                user_id=kajal.id,
                city="Delhi NCR",
                corridor="Old Rajinder Nagar",
                budget_min=12000,
                budget_max=18000,
                move_in_month="Dec 2026",
                habits={
                    "food": "Vegetarian kitchen",
                    "schedule": "Early riser",
                    "cleanliness": "Quiet & studious"
                }
            )
            db.add(k_pref)
        
        # Kajal Detailed Profile
        k_prof = db.query(DetailedProfile).filter(DetailedProfile.user_id == kajal.id).first()
        if not k_prof:
            k_prof = DetailedProfile(
                user_id=kajal.id,
                bio="Preparing full-time for civil services examinations. I follow an early morning routine and spend daytime hours studying at reading rooms in Old Rajinder Nagar. Value silence, personal space, and an organized, peaceful kitchen.",
                occupation="UPSC & Higher Studies Aspirant",
                age=21,
                gender="Female",
                reason="UPSC & Civil Services Coaching",
                roommate_preferences={
                    "roommateGenderPref": "Same gender only",
                    "roommateType": "Students & Exam Aspirants",
                    "roommateVibe": "Quiet & studious (focus hours respected)",
                    "roommateAgeRange": "18-25",
                    "smokingDrinkingTolerance": "Strictly no",
                    "roommateNotes": "Dedicated study hours between 6 AM - 10 PM. Looking for a flatmate who maintains quiet hours and cleans up right after cooking."
                },
                housing_preferences={
                    "houseFormat": "Private room in 2BHK/3BHK shared flat",
                    "leaseLength": "11+ months"
                },
                amenities={
                    "comfort": ["Air Conditioning (AC)", "Attached washroom"],
                    "utilities": ["High-speed Wi-Fi", "Power backup"]
                }
            )
            db.add(k_prof)


        # 2. Kartik Sharma
        kartik_email = "kartik2004@gmail.com"
        kartik = db.query(User).filter(User.email == kartik_email).first()
        if not kartik:
            kartik = User(
                id="usr-kartik",
                email=kartik_email,
                password_hash=hash_password("password123"),
                name="Kartik Sharma",
                role="relocator",
                phone="+91 98111 22334"
            )
            db.add(kartik)
            db.flush()
            print("  + Created Kartik Sharma")
        else:
            kartik.password_hash = hash_password("password123")
            kartik.phone = "+91 98111 22334"
            print("  ~ Updated Kartik Sharma")

        # Kartik Move Preferences
        kt_pref = db.query(MovePreference).filter(MovePreference.user_id == kartik.id).first()
        if not kt_pref:
            kt_pref = MovePreference(
                user_id=kartik.id,
                city="Delhi NCR",
                corridor="Old Rajinder Nagar",
                budget_min=12000,
                budget_max=18000,
                move_in_month="Dec 2026",
                habits={
                    "food": "Flexible kitchen",
                    "schedule": "Regular daytime",
                    "cleanliness": "Shared weekly cleaning"
                }
            )
            db.add(kt_pref)

        # Kartik Detailed Profile
        kt_prof = db.query(DetailedProfile).filter(DetailedProfile.user_id == kartik.id).first()
        if not kt_prof:
            kt_prof = DetailedProfile(
                user_id=kartik.id,
                bio="Backend developer working hybrid for a corporate tech firm. Enjoy exploring weekend coffee spots and keeping common areas tidy. Relaxed weekday evenings, usually working on personal coding projects.",
                occupation="Software Engineer & Relocator",
                age=23,
                gender="Male",
                reason="New Job / Corporate Relocation",
                roommate_preferences={
                    "roommateGenderPref": "Open to any",
                    "roommateType": "Working Professionals",
                    "roommateVibe": "Independent (respects personal space)",
                    "roommateAgeRange": "18-25",
                    "smokingDrinkingTolerance": "OK",
                    "roommateNotes": "Respectful of privacy, comfortable splitting utilities 50-50 promptly."
                },
                housing_preferences={
                    "houseFormat": "Private room in 2BHK/3BHK shared flat",
                    "leaseLength": "11+ months"
                },
                amenities={
                    "comfort": ["Air Conditioning (AC)"],
                    "utilities": ["High-speed Wi-Fi", "Power backup", "Furnished kitchen / Refrigerator"]
                }
            )
            db.add(kt_prof)


        # 3. Sakshi Jha
        sakshi_email = "sakshi.jha@example.com"
        sakshi = db.query(User).filter(User.email == sakshi_email).first()
        if not sakshi:
            sakshi = User(
                id="usr-sakshi",
                email=sakshi_email,
                password_hash=hash_password("password123"),
                name="Sakshi Jha",
                role="relocator",
                phone="+91 98765 43210"
            )
            db.add(sakshi)
            db.flush()
            print("  + Created Sakshi Jha")
        else:
            sakshi.password_hash = hash_password("password123")
            sakshi.phone = "+91 98765 43210"
            print("  ~ Updated Sakshi Jha")

        s_pref = db.query(MovePreference).filter(MovePreference.user_id == sakshi.id).first()
        if not s_pref:
            s_pref = MovePreference(
                user_id=sakshi.id,
                city="Delhi NCR",
                corridor="Old Rajinder Nagar",
                budget_min=12000,
                budget_max=18000,
                move_in_month="Dec 2026",
                habits={
                    "food": "Vegetarian kitchen",
                    "schedule": "Early riser",
                    "cleanliness": "Quiet & studious"
                }
            )
            db.add(s_pref)

        s_prof = db.query(DetailedProfile).filter(DetailedProfile.user_id == sakshi.id).first()
        if not s_prof:
            s_prof = DetailedProfile(
                user_id=sakshi.id,
                bio="Relocating to Delhi for GS foundation classes. Disciplined daily rhythm, vegetarian cooking, looking for a calm flatmate who shares similar academic or professional goals.",
                occupation="UPSC & Civil Services Aspirant",
                age=20,
                gender="Female",
                reason="UPSC & Civil Services Coaching",
                roommate_preferences={
                    "roommateGenderPref": "Same gender only",
                    "roommateType": "Students & Exam Aspirants",
                    "roommateVibe": "Quiet & studious (focus hours respected)",
                    "roommateAgeRange": "18-25",
                    "smokingDrinkingTolerance": "Strictly no",
                    "roommateNotes": "Non-smoker, clean hygiene in kitchen and washroom."
                },
                housing_preferences={
                    "houseFormat": "Private room in 2BHK/3BHK shared flat",
                    "leaseLength": "11+ months"
                },
                amenities={
                    "comfort": ["Air Conditioning (AC)", "Attached washroom"],
                    "utilities": ["High-speed Wi-Fi", "Power backup"]
                }
            )
            db.add(s_prof)

        # 4. Rajesh Sharma (Owner)
        rajesh_email = "rajesh.k@example.com"
        rajesh = db.query(User).filter(User.email == rajesh_email).first()
        if not rajesh:
            rajesh = User(
                id="own-01",
                email=rajesh_email,
                password_hash=hash_password("password123"),
                name="Rajesh Sharma",
                role="owner",
                phone="+91 98230 11223"
            )
            db.add(rajesh)
            db.flush()
            print("  + Created Rajesh Sharma (Owner)")
        else:
            rajesh.password_hash = hash_password("password123")
            print("  ~ Updated Rajesh Sharma (Owner)")

        # 5. Vikram Mehta (Broker)
        vikram_email = "vikram.m@settlemate.in"
        vikram = db.query(User).filter(User.email == vikram_email).first()
        if not vikram:
            vikram = User(
                id="brk-01",
                email=vikram_email,
                password_hash=hash_password("password123"),
                name="Vikram Mehta",
                role="broker",
                phone="+91 99887 76655"
            )
            db.add(vikram)
            db.flush()
            print("  + Created Vikram Mehta (Broker)")
        else:
            vikram.password_hash = hash_password("password123")
            print("  ~ Updated Vikram Mehta (Broker)")

        # 5b. Administrator. Locally it uses the demo password; on a public deployment
        #     (SETTLEMATE_ENV=production) the password MUST come from SEED_ADMIN_PASSWORD,
        #     otherwise no admin is created (use create_admin.py instead).
        admin_email = os.getenv("SEED_ADMIN_EMAIL", "admin@settlemate.in").strip().lower()
        admin_password = os.getenv("SEED_ADMIN_PASSWORD", "")
        is_production = os.getenv("SETTLEMATE_ENV", "development").strip().lower() == "production"
        if not admin_password and not is_production:
            admin_password = "password123"
        if admin_password and len(admin_password) < 10 and is_production:
            print("  ! SEED_ADMIN_PASSWORD must be at least 10 characters in production; admin not created")
            admin_password = ""
        if admin_password:
            admin = db.query(User).filter(User.email == admin_email).first()
            if not admin:
                admin = User(
                    id="adm-01",
                    email=admin_email,
                    password_hash=hash_password(admin_password),
                    name="SettleMate Admin",
                    role="admin",
                )
                db.add(admin)
                db.flush()
                print("  + Created SettleMate Admin")
            else:
                admin.role = "admin"
                admin.password_hash = hash_password(admin_password)
                print("  ~ Updated SettleMate Admin")
        else:
            print("  ! No admin seeded (set SEED_ADMIN_PASSWORD or run create_admin.py)")

        # 6. Seed Verified Properties
        prop1 = db.query(Property).filter(Property.id == "prop-01").first()
        if not prop1:
            prop1 = Property(
                id="prop-01",
                owner_id=rajesh.id,
                title="Spacious 2BHK in Gated Society",
                property_type="2BHK Shared Flat",
                price_per_month=16000,
                deposit=32000,
                location="Old Rajinder Nagar, Delhi",
                city="Delhi NCR",
                amenities=["Air Conditioning", "High-speed Wi-Fi", "Power Backup", "Gated Security", "Attached Washroom"],
                available_date="Dec 2026",
                owner_name="Rajesh Sharma",
                owner_type="Direct Owner",
                description="Well-maintained flat ideal for civil services aspirants or young tech professionals. Direct owner, zero brokerage.",
                image_src="/mock-props/flat1.jpg",
                roommates_needed=2
            )
            db.add(prop1)

        prop2 = db.query(Property).filter(Property.id == "prop-02").first()
        if not prop2:
            prop2 = Property(
                id="prop-02",
                owner_id=rajesh.id,
                title="Quiet 1BHK Floor near Karol Bagh Metro",
                property_type="1BHK Independent",
                price_per_month=14000,
                deposit=28000,
                location="Karol Bagh, Delhi",
                city="Delhi NCR",
                amenities=["Balcony", "Furnished Kitchen", "High-speed Wi-Fi", "Metro 300m"],
                available_date="Dec 2026",
                owner_name="Rajesh Sharma",
                owner_type="Direct Owner",
                description="Quiet street with 24/7 security. Just 300 meters from blue line metro station.",
                image_src="/mock-props/flat2.jpg",
                roommates_needed=1
            )
            db.add(prop2)

        # 7. Seed Accepted Connection between Kajal and Kartik
        conn = db.query(Connection).filter(
            (Connection.from_user_id == kajal.id) & (Connection.to_user_id == kartik.id)
        ).first()
        if not conn:
            conn = Connection(
                id="conn-kajal-kartik",
                from_user_id=kajal.id,
                to_user_id=kartik.id,
                status="accepted",
                note="Hi Kartik, saw we are both moving to Old Rajinder Nagar in Dec 2026. Let's team up for flat hunting!"
            )
            db.add(conn)
            print("  + Created accepted connection between Kajal and Kartik")
        else:
            conn.status = "accepted"

        # 8. Seed Initial Chat Messages between Kajal and Kartik
        msg_count = db.query(Message).filter(
            ((Message.sender_id == kajal.id) & (Message.receiver_id == kartik.id)) |
            ((Message.sender_id == kartik.id) & (Message.receiver_id == kajal.id))
        ).count()

        if msg_count == 0:
            msg1 = Message(
                id="msg-k-1",
                sender_id=kajal.id,
                receiver_id=kartik.id,
                content="Hi Kartik! I saw your profile on SettleMate. We are both heading to Old Rajinder Nagar this December."
            )
            msg2 = Message(
                id="msg-k-2",
                sender_id=kartik.id,
                receiver_id=kajal.id,
                content="Hey Kajal! Glad to connect. I work hybrid in software and am looking for a quiet 2BHK/3BHK shared flat. Have you shortlisted any places?"
            )
            msg3 = Message(
                id="msg-k-3",
                sender_id=kajal.id,
                receiver_id=kartik.id,
                content="Yes, I visited a couple of gated apartments near Bada Bazar Road yesterday with power backup and quiet study corners!"
            )
            db.add_all([msg1, msg2, msg3])
            print("  + Seeded initial conversation between Kajal and Kartik")

        db.commit()
        print("\nSeed completed successfully!")
        print("Database Entities Initialized:")
        print("  1. Kajal Jha     (Relocator - jhakajal2004@gmail.com / password123)")
        print("  2. Kartik Sharma (Relocator - kartik2004@gmail.com / password123)")
        print("  3. Sakshi Jha    (Relocator - sakshi.jha@example.com / password123)")
        print("  4. Rajesh Sharma (Owner     - rajesh.k@example.com / password123)")
        print("  5. Vikram Mehta  (Broker    - vikram.m@settlemate.in / password123)")
        print("  6. Properties & Mutual Connection & Chat History active in database.")

    except Exception as e:
        db.rollback()
        print(f"Error seeding database: {e}")
        raise
    finally:
        db.close()

if __name__ == "__main__":
    seed()
