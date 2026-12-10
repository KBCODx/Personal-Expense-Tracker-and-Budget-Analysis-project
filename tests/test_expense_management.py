"""Automated tests for Expense Management validation, Flask routes, and Oracle SQL parameterization."""

from contextlib import contextmanager
from datetime import datetime
import re
import unittest
from unittest.mock import patch

from backend.app import app


class FakeOracleVar:
    def __init__(self):
        self._val = None

    def set(self, v):
        self._val = v

    def getvalue(self):
        return [self._val]


class InMemoryOracleState:
    """Simulates Oracle USERS, CATEGORIES, and TRANSACTIONS tables for unit/route testing."""

    def __init__(self):
        self.users = [{"user_id": 1, "username": "krishna_bansal"}]
        self.categories = [
            {"category_id": 1, "category_name": "Salary", "category_type": "Income"},
            {"category_id": 2, "category_name": "Food & Dining", "category_type": "Expense"},
            {"category_id": 3, "category_name": "Transportation", "category_type": "Expense"},
        ]
        self.transactions = [
            {
                "transaction_id": 1,
                "user_id": 1,
                "category_id": 1,
                "amount": 5800.00,
                "transaction_type": "Income",
                "description": "December Salary",
                "transaction_date": datetime(2026, 12, 1),
            },
            {
                "transaction_id": 2,
                "user_id": 1,
                "category_id": 2,
                "amount": 120.50,
                "transaction_type": "Expense",
                "description": "Whole Foods Market",
                "transaction_date": datetime(2026, 12, 5),
            },
        ]
        self.next_tx_id = 3
        self.executed_sql = []


class FakeCursor:
    def __init__(self, state: InMemoryOracleState):
        self.state = state
        self.description = []
        self._rows = []
        self.rowcount = 0

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        return False

    def var(self, _dtype):
        return FakeOracleVar()

    def execute(self, sql, params=None):
        params = params or {}
        self.state.executed_sql.append((sql.strip(), dict(params)))
        norm = " ".join(sql.strip().split())

        if norm.startswith("SELECT user_id FROM users WHERE user_id = :user_id"):
            uid = params["user_id"]
            matches = [(u["user_id"],) for u in self.state.users if u["user_id"] == uid]
            self.description = [("USER_ID",)]
            self._rows = matches
            return

        if norm.startswith("SELECT user_id FROM users ORDER BY user_id ASC"):
            self.description = [("USER_ID",)]
            self._rows = [(u["user_id"],) for u in self.state.users[:1]]
            return

        if "FROM categories" in norm and "WHERE category_id = :category_id" in norm:
            cid = params["category_id"]
            matches = [
                (c["category_id"], c["category_name"], c["category_type"])
                for c in self.state.categories
                if c["category_id"] == cid
            ]
            self.description = [("CATEGORY_ID",), ("CATEGORY_NAME",), ("CATEGORY_TYPE",)]
            self._rows = matches
            return

        if "FROM categories" in norm and "LOWER(category_name) = LOWER(:category_name)" in norm:
            cname = params["category_name"].lower()
            ctype = params["category_type"]
            matches = [
                (c["category_id"], c["category_name"], c["category_type"])
                for c in self.state.categories
                if c["category_name"].lower() == cname and c["category_type"] == ctype
            ]
            self.description = [("CATEGORY_ID",), ("CATEGORY_NAME",), ("CATEGORY_TYPE",)]
            self._rows = matches
            return

        if norm.startswith("SELECT category_id, category_name, category_type FROM categories"):
            ctype = params.get("category_type")
            cats = [
                c for c in self.state.categories if not ctype or c["category_type"] == ctype
            ]
            cats.sort(key=lambda c: (c["category_type"], c["category_name"]))
            self.description = [("CATEGORY_ID",), ("CATEGORY_NAME",), ("CATEGORY_TYPE",)]
            self._rows = [(c["category_id"], c["category_name"], c["category_type"]) for c in cats]
            return

        if norm.startswith("INSERT INTO transactions"):
            new_id = self.state.next_tx_id
            self.state.next_tx_id += 1
            self.state.transactions.append(
                {
                    "transaction_id": new_id,
                    "user_id": params["user_id"],
                    "category_id": params["category_id"],
                    "amount": float(params["amount"]),
                    "transaction_type": params["transaction_type"],
                    "description": params["description"],
                    "transaction_date": datetime.strptime(params["transaction_date"], "%Y-%m-%d"),
                }
            )
            params["out_id"].set(new_id)
            self.rowcount = 1
            return

        if norm.startswith("UPDATE transactions"):
            tid = params["transaction_id"]
            found = next((t for t in self.state.transactions if t["transaction_id"] == tid), None)
            if not found:
                self.rowcount = 0
                return
            found["category_id"] = params["category_id"]
            found["amount"] = float(params["amount"])
            found["transaction_type"] = params["transaction_type"]
            found["description"] = params["description"]
            found["transaction_date"] = datetime.strptime(params["transaction_date"], "%Y-%m-%d")
            self.rowcount = 1
            return

        if norm.startswith("DELETE FROM transactions"):
            tid = params["transaction_id"]
            before = len(self.state.transactions)
            self.state.transactions = [
                t for t in self.state.transactions if t["transaction_id"] != tid
            ]
            self.rowcount = before - len(self.state.transactions)
            return

        if "FROM transactions t JOIN categories c ON t.category_id = c.category_id" in norm:
            cat_map = {c["category_id"]: c["category_name"] for c in self.state.categories}
            rows = list(self.state.transactions)

            if "WHERE t.transaction_id = :transaction_id" in norm:
                rows = [r for r in rows if r["transaction_id"] == params["transaction_id"]]
            else:
                if "user_id" in params:
                    rows = [r for r in rows if r["user_id"] == params["user_id"]]
                if "search" in params:
                    needle = params["search"].strip("%").replace("\\%", "%").replace("\\_", "_")
                    rows = [
                        r
                        for r in rows
                        if needle in r["description"].lower()
                        or needle in cat_map[r["category_id"]].lower()
                    ]
                if "tx_date" in params:
                    rows = [
                        r
                        for r in rows
                        if r["transaction_date"].strftime("%Y-%m-%d") == params["tx_date"]
                    ]
                if "tx_month" in params:
                    rows = [
                        r
                        for r in rows
                        if r["transaction_date"].strftime("%Y-%m") == params["tx_month"]
                    ]
                if "category_id" in params:
                    rows = [r for r in rows if r["category_id"] == params["category_id"]]
                if "tx_type" in params:
                    rows = [r for r in rows if r["transaction_type"] == params["tx_type"]]

                if "ORDER BY t.transaction_date ASC" in norm:
                    rows.sort(key=lambda r: (r["transaction_date"], r["transaction_id"]))
                elif "ORDER BY t.amount DESC" in norm:
                    rows.sort(key=lambda r: (-r["amount"], -r["transaction_id"]))
                elif "ORDER BY t.amount ASC" in norm:
                    rows.sort(key=lambda r: (r["amount"], r["transaction_id"]))
                else:
                    rows.sort(key=lambda r: (r["transaction_date"], r["transaction_id"]), reverse=True)

            self.description = [
                ("TRANSACTION_ID",),
                ("USER_ID",),
                ("CATEGORY_ID",),
                ("CATEGORY_NAME",),
                ("AMOUNT",),
                ("TRANSACTION_TYPE",),
                ("DESCRIPTION",),
                ("TRANSACTION_DATE",),
            ]
            self._rows = [
                (
                    r["transaction_id"],
                    r["user_id"],
                    r["category_id"],
                    cat_map[r["category_id"]],
                    r["amount"],
                    r["transaction_type"],
                    r["description"],
                    r["transaction_date"],
                )
                for r in rows
            ]
            return

        raise AssertionError(f"Unhandled SQL in test double: {norm}")

    def fetchone(self):
        return self._rows[0] if self._rows else None

    def fetchall(self):
        return list(self._rows)


class FakeConnection:
    def __init__(self, state: InMemoryOracleState):
        self.state = state
        self.committed = False
        self.rolled_back = False

    def cursor(self):
        return FakeCursor(self.state)

    def commit(self):
        self.committed = True

    def rollback(self):
        self.rolled_back = True


class ExpenseManagementTests(unittest.TestCase):
    def setUp(self):
        self.state = InMemoryOracleState()
        self.client = app.test_client()

        @contextmanager
        def fake_get_connection():
            yield FakeConnection(self.state)

        def fake_execute_query(sql, params=None, fetch_one=False, as_dict=True):
            cur = FakeCursor(self.state)
            cur.execute(sql, params or {})
            if fetch_one:
                row = cur.fetchone()
                if row is None:
                    return None
                cols = [c[0].lower() for c in cur.description]
                return dict(zip(cols, row)) if as_dict else row
            rows = cur.fetchall()
            cols = [c[0].lower() for c in cur.description]
            return [dict(zip(cols, r)) for r in rows] if as_dict else rows

        self.p1 = patch("backend.services.expense_service.get_connection", fake_get_connection)
        self.p2 = patch("backend.services.expense_service.execute_query", fake_execute_query)
        self.p1.start()
        self.p2.start()

    def tearDown(self):
        self.p1.stop()
        self.p2.stop()

    def test_add_expense_and_income_transactions(self):
        # Add Expense
        res_exp = self.client.post(
            "/api/transactions",
            json={
                "description": "Coffee & Bagel",
                "amount": 12.75,
                "transaction_type": "Expense",
                "category_id": 2,
                "transaction_date": "2026-12-10",
            },
        )
        self.assertEqual(res_exp.status_code, 201)
        data_exp = res_exp.get_json()
        self.assertTrue(data_exp["success"])
        self.assertEqual(data_exp["transaction"]["amount"], 12.75)
        self.assertEqual(data_exp["transaction"]["category_name"], "Food & Dining")

        # Add Income
        res_inc = self.client.post(
            "/api/transactions",
            json={
                "description": "Year-End Bonus",
                "amount": 500,
                "transaction_type": "Income",
                "category_id": 1,
                "transaction_date": "2026-12-10",
            },
        )
        self.assertEqual(res_inc.status_code, 201)
        self.assertEqual(res_inc.get_json()["transaction"]["transaction_type"], "Income")

    def test_prevent_zero_negative_and_invalid_inputs(self):
        invalid_payloads = [
            {"description": "Zero", "amount": 0, "transaction_type": "Expense", "category_id": 2, "transaction_date": "2026-12-10"},
            {"description": "Negative", "amount": -45.20, "transaction_type": "Expense", "category_id": 2, "transaction_date": "2026-12-10"},
            {"description": "   ", "amount": 25, "transaction_type": "Expense", "category_id": 2, "transaction_date": "2026-12-10"},
            {"description": "Bad Type", "amount": 25, "transaction_type": "Transfer", "category_id": 2, "transaction_date": "2026-12-10"},
            {"description": "Bad Date", "amount": 25, "transaction_type": "Expense", "category_id": 2, "transaction_date": "10-12-2026"},
            {"description": "Mismatched Category", "amount": 25, "transaction_type": "Expense", "category_id": 1, "transaction_date": "2026-12-10"},
        ]
        for payload in invalid_payloads:
            res = self.client.post("/api/transactions", json=payload)
            self.assertEqual(res.status_code, 400, f"Expected 400 for {payload}")
            self.assertFalse(res.get_json()["success"])

    def test_edit_and_delete_transaction(self):
        # Edit transaction #2
        res_put = self.client.put(
            "/api/transactions/2",
            json={
                "description": "Updated Whole Foods Receipt",
                "amount": 145.00,
                "transaction_type": "Expense",
                "category_id": 2,
                "transaction_date": "2026-12-06",
            },
        )
        self.assertEqual(res_put.status_code, 200)
        updated = res_put.get_json()["transaction"]
        self.assertEqual(updated["description"], "Updated Whole Foods Receipt")
        self.assertEqual(updated["amount"], 145.00)

        # Delete transaction #2
        res_del = self.client.delete("/api/transactions/2")
        self.assertEqual(res_del.status_code, 200)

        # Deleting again yields 404
        res_del_missing = self.client.delete("/api/transactions/2")
        self.assertEqual(res_del_missing.status_code, 404)

    def test_view_search_and_filters(self):
        # Search
        res_search = self.client.get("/api/transactions?search=Whole")
        self.assertEqual(res_search.status_code, 200)
        self.assertEqual(res_search.get_json()["summary"]["count"], 1)

        # Filter by exact date
        res_date = self.client.get("/api/transactions?date=2026-12-01")
        self.assertEqual(res_date.get_json()["summary"]["count"], 1)

        # Filter by month
        res_month = self.client.get("/api/transactions?month=2026-12")
        self.assertEqual(res_month.get_json()["summary"]["count"], 2)

        # Filter by category_id
        res_cat = self.client.get("/api/transactions?category_id=2")
        self.assertEqual(res_cat.get_json()["summary"]["count"], 1)

        # Filter by transaction type
        res_type = self.client.get("/api/transactions?type=Income")
        self.assertEqual(res_type.get_json()["summary"]["count"], 1)

    def test_sql_injection_inputs_use_bind_parameters(self):
        malicious = "'; DROP TABLE transactions; --"
        res = self.client.get(f"/api/transactions?search={malicious}")
        self.assertEqual(res.status_code, 200)

        for sql, params in self.state.executed_sql:
            self.assertNotIn("DROP TABLE", sql)
            if "search" in params:
                self.assertIn(":search", sql)

    def test_frontend_routes_and_static_assets_accessible(self):
        for path in [
            "/templates/add-expense.html",
            "/templates/transactions.html",
            "/frontend/js/api.js",
            "/frontend/js/add-expense.js",
            "/frontend/js/transactions.js",
        ]:
            res = self.client.get(path)
            self.assertEqual(res.status_code, 200, f"Expected 200 for {path}")
            res.close()


if __name__ == "__main__":
    unittest.main()
