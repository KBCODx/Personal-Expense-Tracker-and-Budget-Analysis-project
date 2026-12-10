"""Comprehensive end-to-end verification suite covering all 12 functional scenarios
and technical checks (DB connectivity, SQL/PLSQL, Flask API errors, CSS responsiveness, validation).
"""

from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
import re
import unittest
from unittest.mock import patch

from backend.app import app
from backend.database import test_connection
from tests.test_dashboard import DashboardOracleState, FakeDashboardCursor


class FullE2ECursor(FakeDashboardCursor):
    def execute(self, sql, params=None):
        params = params or {}
        norm = " ".join(sql.strip().split())

        if "TO_CHAR(transaction_date, 'Mon YYYY') AS month_label" in norm:
            uid = params["user_id"]
            s_date = params.get("start_date")
            e_date = params.get("end_date")
            grouped = {}
            for t in self.state.transactions:
                if t["user_id"] != uid:
                    continue
                d_str = t["transaction_date"].strftime("%Y-%m-%d")
                if s_date and d_str < s_date:
                    continue
                if e_date and d_str > e_date:
                    continue
                mk = t["transaction_date"].strftime("%Y-%m")
                ml = t["transaction_date"].strftime("%b %Y")
                grouped.setdefault(
                    mk,
                    {"month_key": mk, "month_label": ml, "income": 0.0, "expenses": 0.0, "transaction_count": 0},
                )
                if t["transaction_type"] == "Income":
                    grouped[mk]["income"] += t["amount"]
                else:
                    grouped[mk]["expenses"] += t["amount"]
                grouped[mk]["transaction_count"] += 1
            self.description = [
                ("MONTH_KEY",),
                ("MONTH_LABEL",),
                ("INCOME",),
                ("EXPENSES",),
                ("TRANSACTION_COUNT",),
            ]
            self._rows = [
                (
                    grouped[k]["month_key"],
                    grouped[k]["month_label"],
                    grouped[k]["income"],
                    grouped[k]["expenses"],
                    grouped[k]["transaction_count"],
                )
                for k in sorted(grouped.keys())
            ]
            return

        if "TO_CHAR(transaction_date, 'YYYY') AS report_year" in norm:
            uid = params["user_id"]
            s_date = params.get("start_date")
            e_date = params.get("end_date")
            grouped = {}
            for t in self.state.transactions:
                if t["user_id"] != uid:
                    continue
                d_str = t["transaction_date"].strftime("%Y-%m-%d")
                if s_date and d_str < s_date:
                    continue
                if e_date and d_str > e_date:
                    continue
                yr = t["transaction_date"].strftime("%Y")
                grouped.setdefault(
                    yr, {"report_year": yr, "income": 0.0, "expenses": 0.0, "transaction_count": 0}
                )
                if t["transaction_type"] == "Income":
                    grouped[yr]["income"] += t["amount"]
                else:
                    grouped[yr]["expenses"] += t["amount"]
                grouped[yr]["transaction_count"] += 1
            self.description = [
                ("REPORT_YEAR",),
                ("INCOME",),
                ("EXPENSES",),
                ("TRANSACTION_COUNT",),
            ]
            self._rows = [
                (
                    grouped[k]["report_year"],
                    grouped[k]["income"],
                    grouped[k]["expenses"],
                    grouped[k]["transaction_count"],
                )
                for k in sorted(grouped.keys())
            ]
            return

        if "FROM categories c LEFT JOIN (" in norm:
            uid = params["user_id"]
            s_date = params.get("start_date")
            e_date = params.get("end_date")
            s_month = params.get("start_month")
            e_month = params.get("end_month")

            rows = []
            for c in self.state.categories:
                if c["category_type"] != "Expense":
                    continue
                cid = c["category_id"]
                matching_tx = [
                    t
                    for t in self.state.transactions
                    if t["user_id"] == uid
                    and t["category_id"] == cid
                    and t["transaction_type"] == "Expense"
                    and (not s_date or t["transaction_date"].strftime("%Y-%m-%d") >= s_date)
                    and (not e_date or t["transaction_date"].strftime("%Y-%m-%d") <= e_date)
                ]
                spent = sum(t["amount"] for t in matching_tx)
                budgeted = sum(
                    limit
                    for (bu, bc, bm), limit in self.state.budgets.items()
                    if bu == uid
                    and bc == cid
                    and (not s_month or bm >= s_month)
                    and (not e_month or bm <= e_month)
                )
                rows.append((cid, c["category_name"], spent, len(matching_tx), budgeted))

            rows.sort(key=lambda r: (-r[2], r[1]))
            self.description = [
                ("CATEGORY_ID",),
                ("CATEGORY_NAME",),
                ("TOTAL_SPENT",),
                ("TX_COUNT",),
                ("BUDGETED_AMOUNT",),
            ]
            self._rows = rows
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

        super().execute(sql, params)


class FullE2EConn:
    def __init__(self, state):
        self.state = state

    def cursor(self):
        return FullE2ECursor(self.state)

    def commit(self):
        pass

    def rollback(self):
        pass


class CompleteE2ETests(unittest.TestCase):
    def setUp(self):
        self.state = DashboardOracleState()
        self.client = app.test_client()

        @contextmanager
        def fake_conn():
            yield FullE2EConn(self.state)

        def fake_exec_query(sql, params=None, fetch_one=False, as_dict=True):
            cur = FullE2ECursor(self.state)
            cur.execute(sql, params or {})
            cols = [c[0].lower() for c in cur.description]
            if fetch_one:
                row = cur.fetchone()
                return dict(zip(cols, row)) if row else None
            return [dict(zip(cols, r)) for r in cur.fetchall()]

        self.patches = [
            patch("backend.services.expense_service.get_connection", fake_conn),
            patch("backend.services.expense_service.execute_query", fake_exec_query),
            patch("backend.services.budget_service.get_connection", fake_conn),
            patch("backend.services.budget_service.execute_query", fake_exec_query),
            patch("backend.services.dashboard_service.execute_query", fake_exec_query),
            patch("backend.services.report_service.execute_query", fake_exec_query),
        ]
        for p in self.patches:
            p.start()

    def tearDown(self):
        for p in self.patches:
            p.stop()

    def test_1_to_12_complete_user_journey(self):
        # 1. Add income (+$1,000 -> Dec income becomes $6,000)
        r_inc = self.client.post(
            "/api/transactions",
            json={
                "description": "Consulting Bonus",
                "amount": 1000.00,
                "transaction_type": "Income",
                "category_id": 1,
                "transaction_date": "2026-12-08",
            },
        )
        self.assertEqual(r_inc.status_code, 201)

        # 2. Add expense (+$100 to Food & Dining -> 300 + 100 = 400 / 500 = 80%!)
        r_exp = self.client.post(
            "/api/transactions",
            json={
                "description": "Swiggy Family Dinner",
                "amount": 100.00,
                "transaction_type": "Expense",
                "transaction_date": "2026-12-09",
            },
        )
        self.assertEqual(r_exp.status_code, 201)
        exp_tx = r_exp.get_json()["transaction"]
        self.assertEqual(exp_tx["category_name"], "Food & Dining")
        exp_id = exp_tx["transaction_id"]

        # 7. Trigger 80% budget warning on Food & Dining (400 / 500 = 80%)
        r_chk_80 = self.client.get("/api/budgets/check?category_id=2&month=2026-12")
        self.assertEqual(r_chk_80.status_code, 200)
        chk_80 = r_chk_80.get_json()["result"]
        self.assertEqual(chk_80["utilization_pct"], 80.0)
        self.assertEqual(chk_80["alert_level"], "WARNING")
        # 6. Calculate remaining budget (500 - 400 = 100)
        self.assertEqual(chk_80["remaining_budget"], 100.0)
        self.assertEqual(chk_80["function_remaining_budget"], 100.0)

        # 3. Edit transaction (change $100 -> $250 => 300 + 250 = 550 / 500 = 110%!)
        r_edit = self.client.put(
            f"/api/transactions/{exp_id}",
            json={
                "description": "Swiggy Party Catering",
                "amount": 250.00,
                "transaction_type": "Expense",
                "category_id": 2,
                "transaction_date": "2026-12-09",
            },
        )
        self.assertEqual(r_edit.status_code, 200)
        self.assertEqual(r_edit.get_json()["transaction"]["amount"], 250.0)

        # 8. Trigger 100% budget exceeded warning (550 / 500 = 110%)
        r_chk_110 = self.client.get("/api/budgets/check?category_id=2&month=2026-12")
        chk_110 = r_chk_110.get_json()["result"]
        self.assertEqual(chk_110["utilization_pct"], 110.0)
        self.assertEqual(chk_110["remaining_budget"], -50.0)
        self.assertEqual(chk_110["alert_level"], "EXCEEDED")

        # 5. Set monthly budget (Overall budget -> $1,500)
        r_set_ob = self.client.post(
            "/api/budgets/overall",
            json={"monthly_budget": 1500.00, "budget_month": "2026-12"},
        )
        self.assertEqual(r_set_ob.status_code, 200)

        # 9 & 12. Calculate monthly expenses & verify dashboard calculations
        r_dash = self.client.get("/api/dashboard?month=2026-12")
        self.assertEqual(r_dash.status_code, 200)
        kpis = r_dash.get_json()["kpis"]
        # Dec Income = 5000 + 1000 = 6000; Dec Expenses = 300 + 250 + 160 + 230 = 940
        self.assertEqual(kpis["total_income"], 6000.0)
        self.assertEqual(kpis["total_expenses"], 940.0)
        self.assertEqual(kpis["remaining_balance"], 5060.0)
        self.assertEqual(kpis["monthly_budget"], 1500.0)

        # 10. Generate category-wise reports
        r_rep = self.client.get("/api/reports/analysis?start_date=2026-12-01&end_date=2026-12-31")
        self.assertEqual(r_rep.status_code, 200)
        rep = r_rep.get_json()
        self.assertEqual(rep["highlights"]["highest_spending_category"]["category_name"], "Food & Dining")
        self.assertEqual(rep["highlights"]["highest_spending_category"]["total_spent"], 550.0)

        # 11. Export CSV
        r_csv = self.client.get("/api/reports/export?type=category&start_date=2026-12-01&end_date=2026-12-31")
        self.assertEqual(r_csv.status_code, 200)
        self.assertIn("Food & Dining", r_csv.data.decode("utf-8"))
        r_csv.close()

        # 4. Delete transaction (remove the $250 expense -> Dec Expenses returns to $690)
        r_del = self.client.delete(f"/api/transactions/{exp_id}")
        self.assertEqual(r_del.status_code, 200)
        r_dash_after = self.client.get("/api/dashboard?month=2026-12")
        self.assertEqual(r_dash_after.get_json()["kpis"]["total_expenses"], 690.0)

    def test_flask_api_json_errors_and_db_connectivity_status(self):
        # 404 & 405 on /api/* return structured JSON instead of HTML
        r_404 = self.client.get("/api/nonexistent")
        self.assertEqual(r_404.status_code, 404)
        self.assertFalse(r_404.get_json()["success"])

        r_405 = self.client.patch("/api/dashboard")
        self.assertEqual(r_405.status_code, 405)
        self.assertFalse(r_405.get_json()["success"])

        # Malformed JSON returns 400 JSON
        r_bad_json = self.client.post("/api/transactions", data="{bad", content_type="application/json")
        self.assertEqual(r_bad_json.status_code, 400)

        # DB connectivity diagnostic never crashes or falls back to SQLite
        db_status = test_connection()
        self.assertIn("connected", db_status)
        self.assertIn("message", db_status)

    def test_sql_scripts_and_frontend_responsiveness(self):
        root = Path(__file__).resolve().parent.parent

        # Verify zero inline grid-template-columns remain in templates
        for html_file in (root / "templates").glob("*.html"):
            content = html_file.read_text(encoding="utf-8")
            self.assertNotIn("grid-template-columns", content, f"Inline grid found in {html_file.name}")

        # Verify responsive media queries exist in styles.css
        css = (root / "static" / "css" / "styles.css").read_text(encoding="utf-8")
        self.assertIn("@media (max-width: 1180px)", css)
        self.assertIn("@media (max-width: 960px)", css)
        self.assertIn("@media (max-width: 640px)", css)

        # Verify PL/SQL script defines required CHECK_BUDGET & GET_REMAINING_BUDGET
        plsql = (root / "database" / "plsql" / "02_budget_pkg.sql").read_text(encoding="utf-8")
        self.assertIn("CREATE OR REPLACE PROCEDURE check_budget", plsql)
        self.assertIn("CREATE OR REPLACE FUNCTION get_remaining_budget", plsql)
        self.assertIn("EXCEEDED", plsql)
        self.assertIn("WARNING", plsql)

        # Verify SQL scripts contain no SQLite/MySQL syntax
        schema_sql = (root / "database" / "schema.sql").read_text(encoding="utf-8")
        self.assertNotIn("AUTOINCREMENT", schema_sql.upper())
        self.assertNotIn("AUTO_INCREMENT", schema_sql.upper())


if __name__ == "__main__":
    unittest.main()
