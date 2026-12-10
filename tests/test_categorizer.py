"""Automated tests for keyword-based automatic expense categorization and manual override."""

from contextlib import contextmanager
import unittest
from unittest.mock import patch

from backend.app import app
from backend.services.categorizer import categorize_expense
from tests.test_expense_management import FakeCursor, InMemoryOracleState


class FakeCatConn:
    def __init__(self, state):
        self.state = state

    def cursor(self):
        return FakeCursor(self.state)

    def commit(self):
        pass

    def rollback(self):
        pass


class CategorizerTests(unittest.TestCase):
    def setUp(self):
        self.state = InMemoryOracleState()
        self.state.categories.extend(
            [
                {"category_id": 4, "category_name": "Shopping", "category_type": "Expense"},
                {"category_id": 5, "category_name": "Utilities", "category_type": "Expense"},
                {"category_id": 6, "category_name": "Healthcare", "category_type": "Expense"},
            ]
        )
        self.client = app.test_client()

        @contextmanager
        def fake_conn():
            yield FakeCatConn(self.state)

        def fake_exec_query(sql, params=None, fetch_one=False, as_dict=True):
            cur = FakeCursor(self.state)
            cur.execute(sql, params or {})
            cols = [c[0].lower() for c in cur.description]
            if fetch_one:
                row = cur.fetchone()
                return dict(zip(cols, row)) if row else None
            return [dict(zip(cols, r)) for r in cur.fetchall()]

        self.p1 = patch("backend.services.expense_service.get_connection", fake_conn)
        self.p2 = patch("backend.services.expense_service.execute_query", fake_exec_query)
        self.p1.start()
        self.p2.start()

    def tearDown(self):
        self.p1.stop()
        self.p2.stop()

    def test_keyword_rules_map_all_examples_to_oracle_categories(self):
        cases = [
            ("Swiggy dinner order", "Food", "Food & Dining", 2),
            ("Zomato lunch", "Food", "Food & Dining", 2),
            ("Restaurant evening meal", "Food", "Food & Dining", 2),
            ("Uber trip to office", "Travel", "Transportation", 3),
            ("Ola cab fare", "Travel", "Transportation", 3),
            ("Metro smart card recharge", "Travel", "Transportation", 3),
            ("Amazon wireless headphones", "Shopping", "Shopping", 4),
            ("Flipkart electronics sale", "Shopping", "Shopping", 4),
            ("Electricity bill payment", "Bills", "Utilities", 5),
            ("Water and gas utility", "Bills", "Utilities", 5),
            ("Hospital consultation", "Healthcare", "Healthcare", 6),
            ("Apollo pharmacy medicine", "Healthcare", "Healthcare", 6),
        ]

        expense_cats = [c for c in self.state.categories if c["category_type"] == "Expense"]
        for desc, expected_group, expected_cat, expected_id in cases:
            res = categorize_expense(desc, expense_cats)
            self.assertTrue(res["matched"], f"Expected match for '{desc}'")
            self.assertEqual(res["suggested_group"], expected_group)
            self.assertEqual(res["category_name"], expected_cat)
            self.assertEqual(res["category_id"], expected_id)

    def test_unknown_description_returns_unmatched(self):
        expense_cats = [c for c in self.state.categories if c["category_type"] == "Expense"]
        res = categorize_expense("Random local vendor XYZ123", expense_cats)
        self.assertFalse(res["matched"])
        self.assertIsNone(res["category_id"])
        self.assertIn("manually", res["message"].lower())

        # Word boundary prevents false positives like "Vegas" matching "gas"
        res_vegas = categorize_expense("Las Vegas souvenir", expense_cats)
        self.assertFalse(res_vegas["matched"])

    def test_categorize_endpoint(self):
        res = self.client.post(
            "/api/transactions/categorize",
            json={"description": "Swiggy lunch bowl"},
        )
        self.assertEqual(res.status_code, 200)
        body = res.get_json()
        self.assertTrue(body["matched"])
        self.assertEqual(body["category_name"], "Food & Dining")
        self.assertEqual(body["category_id"], 2)

    def test_auto_categorize_on_create_and_manual_override_persisted(self):
        # 1. Omit category_id -> auto-categorized to Utilities (5) for "Electricity bill"
        res_auto = self.client.post(
            "/api/transactions",
            json={
                "description": "Electricity bill June",
                "amount": 95.00,
                "transaction_type": "Expense",
                "transaction_date": "2026-12-10",
            },
        )
        self.assertEqual(res_auto.status_code, 201)
        self.assertEqual(res_auto.get_json()["transaction"]["category_name"], "Utilities")

        # 2. Unknown description without manual category -> 400 requesting manual selection
        res_unknown = self.client.post(
            "/api/transactions",
            json={
                "description": "Custom local vendor XYZ",
                "amount": 20.00,
                "transaction_type": "Expense",
                "transaction_date": "2026-12-10",
            },
        )
        self.assertEqual(res_unknown.status_code, 400)

        # 3. User changes suggested category ("Swiggy gift voucher" overridden to Shopping=4)
        res_override = self.client.post(
            "/api/transactions",
            json={
                "description": "Swiggy gift voucher",
                "amount": 50.00,
                "transaction_type": "Expense",
                "category_id": 4,
                "transaction_date": "2026-12-10",
            },
        )
        self.assertEqual(res_override.status_code, 201)
        self.assertEqual(res_override.get_json()["transaction"]["category_name"], "Shopping")


if __name__ == "__main__":
    unittest.main()
