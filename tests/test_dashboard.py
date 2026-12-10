"""Automated tests for the Oracle-backed Dashboard API and live mutation updates."""

from contextlib import contextmanager
from datetime import datetime
import unittest
from unittest.mock import patch

from backend.app import app
from tests.test_budget_management import FakeBudgetCursor, FakePlSqlVar, InMemoryBudgetOracle


class DashboardOracleState(InMemoryBudgetOracle):
    """Extends the Oracle test double with multi-month trends & dashboard SQL queries."""

    def __init__(self):
        super().__init__()
        self.transactions.extend(
            [
                {
                    "transaction_id": 5,
                    "user_id": 1,
                    "category_id": 1,
                    "amount": 4800.00,
                    "transaction_type": "Income",
                    "description": "November Salary",
                    "transaction_date": datetime(2026, 11, 1),
                },
                {
                    "transaction_id": 6,
                    "user_id": 1,
                    "category_id": 2,
                    "amount": 450.00,
                    "transaction_type": "Expense",
                    "description": "November Groceries",
                    "transaction_date": datetime(2026, 11, 10),
                },
            ]
        )
        self.next_tx_id = 7


class FakeDashboardCursor(FakeBudgetCursor):
    def __init__(self, state):
        super().__init__(state)
        self.rowcount = 0

    def var(self, _dtype, _size=None):
        return FakePlSqlVar()

    def execute(self, sql, params=None):
        params = params or {}
        norm = " ".join(sql.strip().split())

        if norm.startswith("SELECT user_id FROM users WHERE user_id = :user_id"):
            uid = params["user_id"]
            self.description = [("USER_ID",)]
            self._rows = [(u["user_id"],) for u in self.state.users if u["user_id"] == uid]
            return

        if "SELECT DISTINCT month_key FROM (" in norm:
            months = {t["transaction_date"].strftime("%Y-%m") for t in self.state.transactions}
            months.update(k[2] for k in self.state.budgets.keys())
            months.update(k[1] for k in self.state.overall_budgets.keys())
            self.description = [("MONTH_KEY",)]
            self._rows = [(m,) for m in sorted(months, reverse=True)]
            return

        if "AS lifetime_income" in norm:
            uid = params["user_id"]
            inc = sum(
                t["amount"]
                for t in self.state.transactions
                if t["user_id"] == uid and t["transaction_type"] == "Income"
            )
            exp = sum(
                t["amount"]
                for t in self.state.transactions
                if t["user_id"] == uid and t["transaction_type"] == "Expense"
            )
            self.description = [("LIFETIME_INCOME",), ("LIFETIME_EXPENSES",)]
            self._rows = [(inc, exp)]
            return

        if "GROUP BY TO_CHAR(transaction_date, 'YYYY-MM')" in norm:
            uid = params["user_id"]
            by_month = {}
            for t in self.state.transactions:
                if t["user_id"] != uid:
                    continue
                mk = t["transaction_date"].strftime("%Y-%m")
                by_month.setdefault(mk, {"income": 0.0, "expenses": 0.0})
                if t["transaction_type"] == "Income":
                    by_month[mk]["income"] += t["amount"]
                else:
                    by_month[mk]["expenses"] += t["amount"]
            self.description = [("MONTH_KEY",), ("INCOME",), ("EXPENSES",)]
            self._rows = [
                (k, by_month[k]["income"], by_month[k]["expenses"])
                for k in sorted(by_month.keys())
            ]
            return

        if "SELECT budget_month, monthly_budget FROM overall_budgets" in norm:
            uid = params["user_id"]
            self.description = [("BUDGET_MONTH",), ("MONTHLY_BUDGET",)]
            self._rows = [
                (m, v) for (u, m), v in self.state.overall_budgets.items() if u == uid
            ]
            return

        if "FROM transactions t JOIN categories c ON t.category_id = c.category_id" in norm:
            cat_map = {c["category_id"]: c["category_name"] for c in self.state.categories}
            rows = list(self.state.transactions)
            if "WHERE t.transaction_id = :transaction_id" in norm:
                rows = [r for r in rows if r["transaction_id"] == params["transaction_id"]]
            else:
                if "user_id" in params:
                    rows = [r for r in rows if r["user_id"] == params["user_id"]]
                if "tx_month" in params:
                    rows = [
                        r
                        for r in rows
                        if r["transaction_date"].strftime("%Y-%m") == params["tx_month"]
                    ]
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
            params["out_id"].set([new_id])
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

        super().execute(sql, params)


class FakeDashboardConn:
    def __init__(self, state):
        self.state = state

    def cursor(self):
        return FakeDashboardCursor(self.state)

    def commit(self):
        pass

    def rollback(self):
        pass


class DashboardTests(unittest.TestCase):
    def setUp(self):
        self.state = DashboardOracleState()
        self.client = app.test_client()

        @contextmanager
        def fake_conn():
            yield FakeDashboardConn(self.state)

        def fake_exec_query(sql, params=None, fetch_one=False, as_dict=True):
            cur = FakeDashboardCursor(self.state)
            cur.execute(sql, params or {})
            cols = [c[0].lower() for c in cur.description]
            if fetch_one:
                row = cur.fetchone()
                return dict(zip(cols, row)) if row else None
            return [dict(zip(cols, r)) for r in cur.fetchall()]

        self.patches = [
            patch("backend.services.dashboard_service.execute_query", fake_exec_query),
            patch("backend.services.budget_service.get_connection", fake_conn),
            patch("backend.services.budget_service.execute_query", fake_exec_query),
            patch("backend.services.expense_service.get_connection", fake_conn),
            patch("backend.services.expense_service.execute_query", fake_exec_query),
        ]
        for p in self.patches:
            p.start()

    def tearDown(self):
        for p in self.patches:
            p.stop()

    def test_dashboard_returns_all_oracle_metrics_and_charts_data(self):
        res = self.client.get("/api/dashboard?month=2026-12")
        self.assertEqual(res.status_code, 200)
        body = res.get_json()
        self.assertTrue(body["success"])

        kpis = body["kpis"]
        self.assertEqual(kpis["total_income"], 5000.0)
        self.assertEqual(kpis["total_expenses"], 690.0)
        self.assertEqual(kpis["remaining_balance"], 4310.0)
        self.assertEqual(kpis["monthly_budget"], 900.0)
        # Lifetime: (5000 + 4800) - (690 + 450) = 9800 - 1140 = 8660
        self.assertEqual(kpis["total_savings"], 8660.0)
        self.assertAlmostEqual(kpis["budget_utilization_pct"], 76.67, places=2)

        self.assertEqual(len(body["monthly_trends"]), 2)
        self.assertEqual(len(body["categories"]), 3)
        self.assertEqual(len(body["alerts"]), 2)  # 80% Transportation + 115% Shopping
        self.assertEqual(len(body["recent_transactions"]), 4)

    def test_dashboard_month_filter_switches_dataset(self):
        res_nov = self.client.get("/api/dashboard?month=2026-11")
        self.assertEqual(res_nov.status_code, 200)
        kpis = res_nov.get_json()["kpis"]
        self.assertEqual(kpis["total_income"], 4800.0)
        self.assertEqual(kpis["total_expenses"], 450.0)
        self.assertEqual(kpis["remaining_balance"], 4350.0)

    def test_dashboard_updates_automatically_after_add_and_delete_transaction(self):
        # Add $150 expense in 2026-12 -> total_expenses goes from 690 to 840 (93.33% of 900)
        add_res = self.client.post(
            "/api/transactions",
            json={
                "description": "Extra Dinner",
                "amount": 150.00,
                "transaction_type": "Expense",
                "category_id": 2,
                "transaction_date": "2026-12-09",
            },
        )
        self.assertEqual(add_res.status_code, 201)
        new_id = add_res.get_json()["transaction"]["transaction_id"]

        dash_after_add = self.client.get("/api/dashboard?month=2026-12").get_json()
        self.assertEqual(dash_after_add["kpis"]["total_expenses"], 840.0)
        self.assertEqual(dash_after_add["kpis"]["overall_alert_level"], "WARNING")

        # Delete that transaction -> reverts cleanly back to 690
        del_res = self.client.delete(f"/api/transactions/{new_id}")
        self.assertEqual(del_res.status_code, 200)

        dash_after_del = self.client.get("/api/dashboard?month=2026-12").get_json()
        self.assertEqual(dash_after_del["kpis"]["total_expenses"], 690.0)
        self.assertEqual(dash_after_del["kpis"]["overall_alert_level"], "OK")

    def test_all_frontend_pages_and_scripts_served_without_sample_data_file(self):
        for path in [
            "/templates/dashboard.html",
            "/templates/add-expense.html",
            "/templates/transactions.html",
            "/templates/manage-budget.html",
            "/templates/reports.html",
            "/frontend/js/layout.js",
            "/frontend/js/api.js",
            "/frontend/js/charts.js",
            "/frontend/js/dashboard.js",
            "/frontend/js/reports.js",
        ]:
            res = self.client.get(path)
            self.assertEqual(res.status_code, 200, f"Expected 200 for {path}")
            res.close()

        res_removed = self.client.get("/frontend/js/data.js")
        self.assertEqual(res_removed.status_code, 404)
        res_removed.close()


if __name__ == "__main__":
    unittest.main()
