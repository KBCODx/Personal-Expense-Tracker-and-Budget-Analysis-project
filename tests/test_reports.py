"""Automated tests for Reports and Expense Analysis (Oracle SQL + pandas + CSV export)."""

from datetime import datetime
import unittest
from unittest.mock import patch

from backend.app import app
from tests.test_dashboard import DashboardOracleState, FakeDashboardCursor


class ReportsTests(unittest.TestCase):
    def setUp(self):
        self.state = DashboardOracleState()
        # Add a 2025 transaction to verify Yearly Expense Report aggregation across multiple years
        self.state.transactions.append(
            {
                "transaction_id": 10,
                "user_id": 1,
                "category_id": 2,
                "amount": 200.00,
                "transaction_type": "Expense",
                "description": "2025 Groceries",
                "transaction_date": datetime(2025, 12, 15),
            }
        )
        self.client = app.test_client()

        def fake_exec_query(sql, params=None, fetch_one=False, as_dict=True):
            params = params or {}
            norm = " ".join(sql.strip().split())

            # Handle report_service Oracle aggregation queries cleanly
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
                    grouped.setdefault(mk, {"month_key": mk, "month_label": ml, "income": 0.0, "expenses": 0.0, "transaction_count": 0})
                    if t["transaction_type"] == "Income":
                        grouped[mk]["income"] += t["amount"]
                    else:
                        grouped[mk]["expenses"] += t["amount"]
                    grouped[mk]["transaction_count"] += 1
                rows = [grouped[k] for k in sorted(grouped.keys())]
                return rows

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
                    grouped.setdefault(yr, {"report_year": yr, "income": 0.0, "expenses": 0.0, "transaction_count": 0})
                    if t["transaction_type"] == "Income":
                        grouped[yr]["income"] += t["amount"]
                    else:
                        grouped[yr]["expenses"] += t["amount"]
                    grouped[yr]["transaction_count"] += 1
                return [grouped[k] for k in sorted(grouped.keys())]

            if "FROM categories c LEFT JOIN (" in norm:
                uid = params["user_id"]
                s_date = params.get("start_date")
                e_date = params.get("end_date")
                s_month = params.get("start_month")
                e_month = params.get("end_month")

                results = []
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
                    results.append(
                        {
                            "category_id": cid,
                            "category_name": c["category_name"],
                            "total_spent": spent,
                            "tx_count": len(matching_tx),
                            "budgeted_amount": budgeted,
                        }
                    )
                results.sort(key=lambda r: (-r["total_spent"], r["category_name"]))
                return results

            cur = FakeDashboardCursor(self.state)
            cur.execute(sql, params)
            cols = [c[0].lower() for c in cur.description]
            if fetch_one:
                row = cur.fetchone()
                return dict(zip(cols, row)) if row else None
            return [dict(zip(cols, r)) for r in cur.fetchall()]

        self.p1 = patch("backend.services.report_service.execute_query", fake_exec_query)
        self.p2 = patch("backend.services.expense_service.execute_query", fake_exec_query)
        self.p1.start()
        self.p2.start()

    def tearDown(self):
        self.p1.stop()
        self.p2.stop()

    def test_full_reports_analysis_with_pandas_metrics(self):
        res = self.client.get("/api/reports/analysis")
        self.assertEqual(res.status_code, 200)
        body = res.get_json()
        self.assertTrue(body["success"])

        h = body["highlights"]
        # Income: 5000 (Dec 2026) + 4800 (Nov 2026) = 9800
        self.assertEqual(h["total_income"], 9800.0)
        # Expenses: 690 (Dec 2026) + 450 (Nov 2026) + 200 (Dec 2025) = 1340
        self.assertEqual(h["total_expenses"], 1340.0)
        self.assertEqual(h["total_savings"], 8460.0)
        # Average monthly expenses across 3 months: 1340 / 3 = 446.67
        self.assertEqual(h["average_monthly_expenses"], 446.67)
        # Highest spending category: Food & Dining (300 + 450 + 200 = 950)
        self.assertEqual(h["highest_spending_category"]["category_name"], "Food & Dining")
        self.assertEqual(h["highest_spending_category"]["total_spent"], 950.0)
        # Yearly report spans 2025 and 2026
        years = [y["report_year"] for y in body["yearly_report"]]
        self.assertEqual(years, ["2025", "2026"])

    def test_date_range_filter_and_validation(self):
        # Filter to December 2026 only
        res = self.client.get("/api/reports/analysis?start_date=2026-12-01&end_date=2026-12-31")
        self.assertEqual(res.status_code, 200)
        h = res.get_json()["highlights"]
        self.assertEqual(h["total_income"], 5000.0)
        self.assertEqual(h["total_expenses"], 690.0)
        self.assertEqual(h["total_budgeted"], 900.0)
        self.assertAlmostEqual(h["overall_budget_utilization_pct"], 76.67, places=2)

        # Invalid date range (start > end) returns 400
        bad = self.client.get("/api/reports/analysis?start_date=2026-12-31&end_date=2026-12-01")
        self.assertEqual(bad.status_code, 400)

    def test_csv_exports_for_all_report_types(self):
        for rtype in ["category", "monthly", "yearly", "budget_utilization"]:
            res = self.client.get(
                f"/api/reports/export?type={rtype}&start_date=2026-12-01&end_date=2026-12-31"
            )
            self.assertEqual(res.status_code, 200)
            self.assertIn("text/csv", res.content_type)
            text = res.data.decode("utf-8")
            self.assertTrue(len(text.strip()) > 0)
            res.close()


if __name__ == "__main__":
    unittest.main()
