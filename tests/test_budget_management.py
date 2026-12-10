"""Automated tests for Budget Management PL/SQL integration and threshold alerts."""

from contextlib import contextmanager
from datetime import datetime
import unittest
from unittest.mock import patch

from backend.app import app


class FakePlSqlVar:
    def __init__(self):
        self._val = None

    def set(self, v):
        self._val = v

    def getvalue(self):
        return self._val


class InMemoryBudgetOracle:
    """Simulates Oracle tables and PL/SQL CHECK_BUDGET / GET_REMAINING_BUDGET logic."""

    def __init__(self):
        self.users = [{"user_id": 1, "username": "krishna_bansal"}]
        self.categories = [
            {"category_id": 1, "category_name": "Salary", "category_type": "Income"},
            {"category_id": 2, "category_name": "Food & Dining", "category_type": "Expense"},
            {"category_id": 3, "category_name": "Transportation", "category_type": "Expense"},
            {"category_id": 4, "category_name": "Shopping", "category_type": "Expense"},
        ]
        # Start with Food & Dining spent = 300 (60% of 500), Transportation = 160 (80% of 200),
        # Shopping = 230 (115% of 200) -> tests <80%, =80%, >100% simultaneously!
        self.transactions = [
            {
                "transaction_id": 1,
                "user_id": 1,
                "category_id": 1,
                "amount": 5000.00,
                "transaction_type": "Income",
                "description": "Salary",
                "transaction_date": datetime(2026, 12, 1),
            },
            {
                "transaction_id": 2,
                "user_id": 1,
                "category_id": 2,
                "amount": 300.00,
                "transaction_type": "Expense",
                "description": "Groceries",
                "transaction_date": datetime(2026, 12, 3),
            },
            {
                "transaction_id": 3,
                "user_id": 1,
                "category_id": 3,
                "amount": 160.00,
                "transaction_type": "Expense",
                "description": "Fuel & Transit",
                "transaction_date": datetime(2026, 12, 4),
            },
            {
                "transaction_id": 4,
                "user_id": 1,
                "category_id": 4,
                "amount": 230.00,
                "transaction_type": "Expense",
                "description": "Winter Apparel",
                "transaction_date": datetime(2026, 12, 5),
            },
        ]
        self.budgets = {
            (1, 2, "2026-12"): 500.00,  # 300/500 = 60% (<80%)
            (1, 3, "2026-12"): 200.00,  # 160/200 = 80% (=80%)
            (1, 4, "2026-12"): 200.00,  # 230/200 = 115% (>100%)
        }
        self.overall_budgets = {(1, "2026-12"): 900.00}
        self.called_procs = []
        self.called_funcs = []


class FakeBudgetCursor:
    def __init__(self, state: InMemoryBudgetOracle):
        self.state = state
        self.description = []
        self._rows = []

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        return False

    def var(self, _dtype, _size=None):
        return FakePlSqlVar()

    def _compute_remaining(self, user_id, category_id, month):
        limit = self.state.budgets.get((user_id, category_id, month), 0.0)
        spent = sum(
            t["amount"]
            for t in self.state.transactions
            if t["user_id"] == user_id
            and t["category_id"] == category_id
            and t["transaction_type"] == "Expense"
            and t["transaction_date"].strftime("%Y-%m") == month
        )
        return round(limit - spent, 2), round(spent, 2), round(limit, 2)

    def callfunc(self, name, _ret_type, args):
        self.state.called_funcs.append((name, list(args)))
        if name == "GET_REMAINING_BUDGET":
            user_id, category_id, month = args
            remaining, _, _ = self._compute_remaining(user_id, category_id, month)
            return remaining
        raise AssertionError(f"Unexpected function: {name}")

    def callproc(self, name, args):
        self.state.called_procs.append(name)
        if name == "SET_OVERALL_BUDGET":
            user_id, monthly_budget, month = args
            self.state.overall_budgets[(user_id, month)] = float(monthly_budget)
            return
        if name == "SET_CATEGORY_BUDGET":
            user_id, category_id, monthly_limit, month = args
            self.state.budgets[(user_id, category_id, month)] = float(monthly_limit)
            return
        if name == "CHECK_BUDGET":
            (
                user_id,
                category_id,
                out_spent,
                out_limit,
                out_remaining,
                out_pct,
                out_level,
                out_msg,
                month,
            ) = args
            remaining, spent, limit = self._compute_remaining(user_id, category_id, month)
            cat = next(c for c in self.state.categories if c["category_id"] == category_id)
            cat_name = cat["category_name"]

            out_spent.set(spent)
            out_limit.set(limit)
            out_remaining.set(remaining)

            if limit <= 0:
                out_pct.set(0)
                out_level.set("NO_BUDGET")
                out_msg.set(f"No monthly budget set for {cat_name} ({month}).")
                return

            pct = round((spent / limit) * 100, 2)
            out_pct.set(pct)
            if pct > 100:
                out_level.set("EXCEEDED")
                out_msg.set(
                    f"EXCEEDED: {cat_name} spending ({spent:,.2f}) exceeded the {limit:,.2f} budget ({pct:.2f}% used)."
                )
            elif pct >= 80:
                out_level.set("WARNING")
                out_msg.set(
                    f"WARNING: {cat_name} spending has reached {pct:.2f}% of the {limit:,.2f} budget."
                )
            else:
                out_level.set("OK")
                out_msg.set(f"ON TRACK: {cat_name} is at {pct:.2f}%.")
            return

        raise AssertionError(f"Unexpected procedure: {name}")

    def execute(self, sql, params=None):
        params = params or {}
        norm = " ".join(sql.strip().split())

        if norm.startswith("SELECT user_id FROM users ORDER BY user_id ASC"):
            self.description = [("USER_ID",)]
            self._rows = [(self.state.users[0]["user_id"],)]
            return

        if "FROM categories WHERE category_id = :cid" in norm:
            cid = params["cid"]
            matches = [
                (c["category_id"], c["category_name"], c["category_type"])
                for c in self.state.categories
                if c["category_id"] == cid
            ]
            self.description = [("CATEGORY_ID",), ("CATEGORY_NAME",), ("CATEGORY_TYPE",)]
            self._rows = matches
            return

        if norm.startswith("SELECT category_id, category_name, category_type FROM categories"):
            ctype = params.get("category_type")
            cats = [c for c in self.state.categories if not ctype or c["category_type"] == ctype]
            cats.sort(key=lambda c: (c["category_type"], c["category_name"]))
            self.description = [("CATEGORY_ID",), ("CATEGORY_NAME",), ("CATEGORY_TYPE",)]
            self._rows = [(c["category_id"], c["category_name"], c["category_type"]) for c in cats]
            return

        if "FROM overall_budgets" in norm:
            val = self.state.overall_budgets.get((params["user_id"], params["budget_month"]))
            self.description = [("MONTHLY_BUDGET",)]
            self._rows = [(val,)] if val is not None else []
            return

        if "SUM(CASE WHEN transaction_type = 'Income'" in norm:
            uid = params["user_id"]
            month = params["budget_month"]
            month_tx = [
                t
                for t in self.state.transactions
                if t["user_id"] == uid and t["transaction_date"].strftime("%Y-%m") == month
            ]
            inc = sum(t["amount"] for t in month_tx if t["transaction_type"] == "Income")
            exp = sum(t["amount"] for t in month_tx if t["transaction_type"] == "Expense")
            inc_cnt = sum(1 for t in month_tx if t["transaction_type"] == "Income")
            exp_cnt = sum(1 for t in month_tx if t["transaction_type"] == "Expense")
            self.description = [
                ("TOTAL_INCOME",),
                ("TOTAL_EXPENSES",),
                ("INCOME_COUNT",),
                ("EXPENSE_COUNT",),
            ]
            self._rows = [(inc, exp, inc_cnt, exp_cnt)]
            return

        raise AssertionError(f"Unhandled SQL: {norm}")

    def fetchone(self):
        return self._rows[0] if self._rows else None

    def fetchall(self):
        return list(self._rows)


class FakeBudgetConn:
    def __init__(self, state: InMemoryBudgetOracle):
        self.state = state

    def cursor(self):
        return FakeBudgetCursor(self.state)

    def commit(self):
        pass

    def rollback(self):
        pass


class BudgetManagementTests(unittest.TestCase):
    def setUp(self):
        self.state = InMemoryBudgetOracle()
        self.client = app.test_client()

        @contextmanager
        def fake_conn():
            yield FakeBudgetConn(self.state)

        def fake_exec_query(sql, params=None, fetch_one=False, as_dict=True):
            cur = FakeBudgetCursor(self.state)
            cur.execute(sql, params or {})
            cols = [c[0].lower() for c in cur.description]
            if fetch_one:
                row = cur.fetchone()
                return dict(zip(cols, row)) if row else None
            return [dict(zip(cols, r)) for r in cur.fetchall()]

        self.p1 = patch("backend.services.budget_service.get_connection", fake_conn)
        self.p2 = patch("backend.services.budget_service.execute_query", fake_exec_query)
        self.p3 = patch("backend.services.expense_service.execute_query", fake_exec_query)
        self.p1.start()
        self.p2.start()
        self.p3.start()

    def tearDown(self):
        self.p1.stop()
        self.p2.stop()
        self.p3.stop()

    def test_check_budget_below_80_percent(self):
        # Food & Dining: 300 / 500 = 60% -> OK
        res = self.client.get("/api/budgets/check?category_id=2&month=2026-12")
        self.assertEqual(res.status_code, 200)
        data = res.get_json()["result"]
        self.assertEqual(data["utilization_pct"], 60.0)
        self.assertEqual(data["remaining_budget"], 200.0)
        self.assertEqual(data["function_remaining_budget"], 200.0)
        self.assertEqual(data["alert_level"], "OK")
        self.assertIn("CHECK_BUDGET", self.state.called_procs)
        self.assertIn("GET_REMAINING_BUDGET", [f[0] for f in self.state.called_funcs])

    def test_check_budget_at_80_percent(self):
        # Transportation: 160 / 200 = 80% -> WARNING
        res = self.client.get("/api/budgets/check?category_id=3&month=2026-12")
        self.assertEqual(res.status_code, 200)
        data = res.get_json()["result"]
        self.assertEqual(data["utilization_pct"], 80.0)
        self.assertEqual(data["remaining_budget"], 40.0)
        self.assertEqual(data["function_remaining_budget"], 40.0)
        self.assertEqual(data["alert_level"], "WARNING")
        self.assertIn("WARNING", data["alert_message"])

    def test_check_budget_above_100_percent(self):
        # Shopping: 230 / 200 = 115% -> EXCEEDED
        res = self.client.get("/api/budgets/check?category_id=4&month=2026-12")
        self.assertEqual(res.status_code, 200)
        data = res.get_json()["result"]
        self.assertEqual(data["utilization_pct"], 115.0)
        self.assertEqual(data["remaining_budget"], -30.0)
        self.assertEqual(data["function_remaining_budget"], -30.0)
        self.assertEqual(data["alert_level"], "EXCEEDED")
        self.assertIn("EXCEEDED", data["alert_message"])

    def test_set_overall_and_category_budgets_and_dashboard_alerts(self):
        # Update overall budget
        r1 = self.client.post(
            "/api/budgets/overall",
            json={"monthly_budget": 1000, "budget_month": "2026-12"},
        )
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.get_json()["monthly_budget"], 1000.0)

        # Update Food & Dining limit to 350 -> 300/350 = 85.71% (triggers WARNING!)
        r2 = self.client.post(
            "/api/budgets/category",
            json={"category_id": 2, "monthly_limit": 350, "budget_month": "2026-12"},
        )
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r2.get_json()["budget"]["alert_level"], "WARNING")

        # Overview returns all active alerts for dashboard
        ov = self.client.get("/api/budgets/overview?month=2026-12")
        self.assertEqual(ov.status_code, 200)
        body = ov.get_json()
        self.assertEqual(body["total_income"], 5000.0)
        self.assertEqual(body["total_expenses"], 690.0)
        self.assertEqual(body["remaining_balance"], 4310.0)
        self.assertEqual(len(body["alerts"]), 3)

    def test_reject_invalid_budget_limits(self):
        r_zero = self.client.post(
            "/api/budgets/overall",
            json={"monthly_budget": 0, "budget_month": "2026-12"},
        )
        self.assertEqual(r_zero.status_code, 400)

        r_neg = self.client.post(
            "/api/budgets/category",
            json={"category_id": 2, "monthly_limit": -50, "budget_month": "2026-12"},
        )
        self.assertEqual(r_neg.status_code, 400)

        r_inc_cat = self.client.post(
            "/api/budgets/category",
            json={"category_id": 1, "monthly_limit": 500, "budget_month": "2026-12"},
        )
        self.assertEqual(r_inc_cat.status_code, 400)

    def test_dashboard_and_budget_pages_accessible(self):
        for path in [
            "/templates/dashboard.html",
            "/templates/manage-budget.html",
            "/frontend/js/dashboard.js",
            "/frontend/js/manage-budget.js",
        ]:
            res = self.client.get(path)
            self.assertEqual(res.status_code, 200)
            res.close()


if __name__ == "__main__":
    unittest.main()
