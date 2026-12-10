"""User authentication and secure password hashing service backed by Oracle USERS."""

import re
from typing import Any, Dict

import oracledb
from werkzeug.security import check_password_hash, generate_password_hash

from backend.database import DatabaseQueryError, execute_query, get_connection
from backend.services.expense_service import ValidationError

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
USERNAME_REGEX = re.compile(r"^[A-Za-z0-9_.-]{3,50}$")


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using salted PBKDF2-HMAC-SHA256."""
    if not plain_password or len(plain_password) < 8:
        raise ValidationError("Password must be at least 8 characters long.")
    return generate_password_hash(plain_password, method="pbkdf2:sha256", salt_length=16)


def verify_password(plain_password: str, stored_hash: str) -> bool:
    """Verify a plaintext password against its stored PBKDF2 hash."""
    if not plain_password or not stored_hash:
        return False
    return check_password_hash(stored_hash, plain_password)


def register_user(username: str, email: str, password: str) -> Dict[str, Any]:
    """Register a new user in Oracle USERS with a salted password hash."""
    clean_user = str(username or "").strip()
    clean_email = str(email or "").strip().lower()

    if not USERNAME_REGEX.match(clean_user):
        raise ValidationError(
            "Username must be 3-50 characters and contain only letters, digits, ., _, or -."
        )
    if not EMAIL_REGEX.match(clean_email) or len(clean_email) > 120:
        raise ValidationError("Please provide a valid email address.")

    password_hash = hash_password(str(password or ""))

    existing = execute_query(
        """
        SELECT user_id
        FROM users
        WHERE LOWER(username) = LOWER(:username) OR LOWER(email) = LOWER(:email)
        """,
        {"username": clean_user, "email": clean_email},
        fetch_one=True,
    )
    if existing:
        raise ValidationError("Username or email is already registered.")

    with get_connection() as conn:
        try:
            with conn.cursor() as cursor:
                out_id = cursor.var(oracledb.NUMBER)
                cursor.execute(
                    """
                    INSERT INTO users (user_id, username, email, password)
                    VALUES (seq_users_id.NEXTVAL, :username, :email, :password)
                    RETURNING user_id INTO :out_id
                    """,
                    {
                        "username": clean_user,
                        "email": clean_email,
                        "password": password_hash,
                        "out_id": out_id,
                    },
                )
                new_id = int(out_id.getvalue()[0])
            conn.commit()
        except oracledb.Error as exc:
            conn.rollback()
            raise DatabaseQueryError(f"Failed to register user: {exc}") from exc

    return {
        "user_id": new_id,
        "username": clean_user,
        "email": clean_email,
    }


def authenticate_user(username: str, password: str) -> Dict[str, Any]:
    """Authenticate a user by username/email and salted password hash."""
    identifier = str(username or "").strip()
    raw_password = str(password or "")

    if not identifier or not raw_password:
        raise ValidationError("Username and password are required.")

    row = execute_query(
        """
        SELECT user_id, username, email, password
        FROM users
        WHERE LOWER(username) = LOWER(:identifier)
           OR LOWER(email) = LOWER(:identifier)
        """,
        {"identifier": identifier},
        fetch_one=True,
    )
    if not row or not verify_password(raw_password, row["password"]):
        raise ValidationError("Invalid username or password.")

    return {
        "user_id": int(row["user_id"]),
        "username": row["username"],
        "email": row["email"],
    }
