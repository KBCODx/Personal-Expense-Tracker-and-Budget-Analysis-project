"""Security tests for password hashing, credential redaction, and SQL injection safety."""

from contextlib import contextmanager
import unittest
from unittest.mock import patch

from backend.app import app
from backend.config import Config
from backend.database import _sanitize_error_message
from backend.services.auth_service import hash_password, verify_password
from tests.test_expense_management import FakeOracleVar


class AuthOracleState:
    def __init__(self):
        self.users = []
        self.next_id = 1
        self.executed_sql = []


class FakeAuthCursor:
    def __init__(self, state):
        self.state = state
        self.description = []
        self._rows = []

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def var(self, _dtype):
        return FakeOracleVar()

    def execute(self, sql, params=None):
        params = params or {}
        self.state.executed_sql.append((sql.strip(), dict(params)))
        norm = " ".join(sql.strip().split())

        if "WHERE LOWER(username) = LOWER(:username) OR LOWER(email) = LOWER(:email)" in norm:
            u = params["username"].lower()
            e = params["email"].lower()
            self.description = [("USER_ID",)]
            self._rows = [
                (row["user_id"],)
                for row in self.state.users
                if row["username"].lower() == u or row["email"].lower() == e
            ]
            return

        if norm.startswith("INSERT INTO users"):
            nid = self.state.next_id
            self.state.next_id += 1
            self.state.users.append(
                {
                    "user_id": nid,
                    "username": params["username"],
                    "email": params["email"],
                    "password": params["password"],
                }
            )
            params["out_id"].set(nid)
            return

        if "SELECT user_id, username, email, password FROM users" in norm:
            ident = params["identifier"].lower()
            self.description = [("USER_ID",), ("USERNAME",), ("EMAIL",), ("PASSWORD",)]
            self._rows = [
                (r["user_id"], r["username"], r["email"], r["password"])
                for r in self.state.users
                if r["username"].lower() == ident or r["email"].lower() == ident
            ]
            return

        raise AssertionError(f"Unhandled SQL: {norm}")

    def fetchone(self):
        return self._rows[0] if self._rows else None

    def fetchall(self):
        return list(self._rows)


class FakeAuthConn:
    def __init__(self, state):
        self.state = state

    def cursor(self):
        return FakeAuthCursor(self.state)

    def commit(self):
        pass

    def rollback(self):
        pass


class SecurityAndAuthTests(unittest.TestCase):
    def setUp(self):
        self.state = AuthOracleState()
        self.client = app.test_client()

        @contextmanager
        def fake_conn():
            yield FakeAuthConn(self.state)

        def fake_exec_query(sql, params=None, fetch_one=False, as_dict=True):
            cur = FakeAuthCursor(self.state)
            cur.execute(sql, params or {})
            cols = [c[0].lower() for c in cur.description]
            if fetch_one:
                row = cur.fetchone()
                return dict(zip(cols, row)) if row else None
            return [dict(zip(cols, r)) for r in cur.fetchall()]

        self.p1 = patch("backend.services.auth_service.get_connection", fake_conn)
        self.p2 = patch("backend.services.auth_service.execute_query", fake_exec_query)
        self.p1.start()
        self.p2.start()

    def tearDown(self):
        self.p1.stop()
        self.p2.stop()

    def test_salted_password_hashing_and_verification(self):
        h1 = hash_password("StrongPass!2026")
        h2 = hash_password("StrongPass!2026")
        self.assertTrue(h1.startswith("pbkdf2:sha256:"))
        self.assertNotEqual(h1, h2)  # unique salt per hash
        self.assertNotIn("StrongPass!2026", h1)
        self.assertTrue(verify_password("StrongPass!2026", h1))
        self.assertFalse(verify_password("WrongPassword", h1))

    def test_register_login_and_sql_injection_protection(self):
        reg = self.client.post(
            "/api/auth/register",
            json={
                "username": "krishna_test",
                "email": "krishna.test@example.com",
                "password": "MySecurePassword#99",
            },
        )
        self.assertEqual(reg.status_code, 201)
        reg_json = reg.get_json()
        self.assertNotIn("password", reg_json["user"])
        # Stored password in Oracle is hashed, never plaintext
        self.assertTrue(self.state.users[0]["password"].startswith("pbkdf2:sha256:"))

        # SQL injection attempt on login fails cleanly with 401 and binds :identifier
        sqli = self.client.post(
            "/api/auth/login",
            json={"username": "' OR '1'='1", "password": "anything"},
        )
        self.assertEqual(sqli.status_code, 401)
        for sql, _params in self.state.executed_sql:
            self.assertNotIn("' OR '1'='1", sql)

        # Valid login succeeds and sets session
        ok = self.client.post(
            "/api/auth/login",
            json={"username": "krishna_test", "password": "MySecurePassword#99"},
        )
        self.assertEqual(ok.status_code, 200)
        me = self.client.get("/api/auth/me").get_json()
        self.assertTrue(me["authenticated"])

    def test_credential_sanitization_and_secret_key(self):
        self.assertNotEqual(Config.SECRET_KEY, "replace-with-a-strong-random-secret-key")
        with patch.object(Config, "ORACLE_PASSWORD", "SuperSecret123"):
            sanitized = _sanitize_error_message("Failed login with password SuperSecret123 on XEPDB1")
            self.assertNotIn("SuperSecret123", sanitized)
            self.assertIn("***", sanitized)


if __name__ == "__main__":
    unittest.main()
