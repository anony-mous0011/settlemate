"""
Reset a user's password directly in the database (admin / demo helper).

Usage (from the backend folder):
    python reset_password.py <email> <new_password>
    python reset_password.py --list          # show all accounts and their roles
"""

import os
import sys

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models.models import User


def main() -> int:
    db = SessionLocal()
    try:
        print(f"Database: {settings.DATABASE_URL}")
        if len(sys.argv) == 2 and sys.argv[1] == "--list":
            for u in db.query(User).order_by(User.role, User.email).all():
                print(f"  {u.role:10} {u.email:35} {u.name}")
            return 0

        if len(sys.argv) != 3:
            print(__doc__)
            return 1

        email, new_password = sys.argv[1].strip().lower(), sys.argv[2]
        if len(new_password) < 6:
            print("Password must be at least 6 characters.")
            return 1

        user = db.query(User).filter(User.email == email).first()
        if not user:
            print(f"No user found with email {email}")
            return 1

        user.password_hash = hash_password(new_password)
        db.commit()
        print(f"Password updated for {user.email} ({user.role}).")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
