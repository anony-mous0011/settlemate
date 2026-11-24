"""
Create a SettleMate administrator, or promote an existing account to admin.
Admins can't sign up through the website; this script is the only way in.

Usage (from the backend folder):
    python create_admin.py admin@example.com "Admin Name"
The password is asked for interactively (never pass it on the command line).
"""
import getpass
import os
import sys

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.core.database import Base, SessionLocal, engine
from app.core.migrations import run_migrations
from app.core.security import hash_password
import app.models.models  # noqa: F401
import app.models.verification  # noqa: F401
from app.models.models import User


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 1
    email = sys.argv[1].strip().lower()
    name = sys.argv[2].strip() if len(sys.argv) > 2 else "SettleMate Admin"

    Base.metadata.create_all(bind=engine)
    run_migrations(engine)
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email).first()
        password = getpass.getpass("New admin password (min 10 characters): ")
        if len(password) < 10:
            print("Password must be at least 10 characters.")
            return 1
        if getpass.getpass("Repeat password: ") != password:
            print("Passwords don't match.")
            return 1
        if user:
            user.role = "admin"
            user.status = "active"
            user.password_hash = hash_password(password)
            print(f"Promoted existing account {email} to admin.")
        else:
            db.add(User(email=email, name=name, role="admin", password_hash=hash_password(password)))
            print(f"Created admin account {email}.")
        db.commit()
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
