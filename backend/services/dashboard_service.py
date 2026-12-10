"""Dashboard analytics service backed strictly by Oracle Database and PL/SQL."""

from datetime import datetime
from typing import Any, Dict, List, Optional

from backend.database import execute_query
from backend.services.budget_service import get_budget_overview, validate_month
from backend.services.expense_service import list_transactions, resolve_user_id


def _get_available_months(user_id: int, selected_month: str) -> List[Dict[str, str]]:
    """Query Oracle for all months with transactions or budgets, including selected_month."""
    rows = execute_query(
        """
        SELECT DISTINCT month_key FROM (
            SELECT TO_CHAR(transaction_date, 'YYYY-MM') AS month_key
            FROM transactions
            WHERE user_id = :user_id
            UNION
            SELECT budget_month AS month_key
            FROM budgets
            WHERE user_id = :user_id
            UNION
            SELECT budget_month AS month_key
            FROM overall_budgets
            WHERE user_id = :user_id
        )
        ORDER BY month_key DESC
        """,
        {"user_id": user_id},
    ) or []

    month_keys = {r["month_key"] for r in rows if r.get("month_key")}
    month_keys.add(selected_month)
    month_keys.add(datetime.now().strftime("%Y-%m"))

    formatted = []
    for key in sorted(month_keys, reverse=True):
        try:
            label = datetime.strptime(key, "%Y-%m").strftime("%B %Y")
        except ValueError:
            label = key
        formatted.append({"key": key, "label": label})
    return formatted


def _get_total_savings(user_id: int) -> Dict[str, float]:
    """Compute cumulative lifetime income, expenses, and total savings from Oracle."""
    row = execute_query(
        """
        SELECT
            NVL(SUM(CASE WHEN transaction_type = 'Income'  THEN amount ELSE 0 END), 0) AS lifetime_income,
            NVL(SUM(CASE WHEN transaction_type = 'Expense' THEN amount ELSE 0 END), 0) AS lifetime_expenses
        FROM transactions
        WHERE user_id = :user_id
        """,
        {"user_id": user_id},
        fetch_one=True,
    ) or {}

    lifetime_income = round(float(row.get("lifetime_income") or 0), 2)
    lifetime_expenses = round(float(row.get("lifetime_expenses") or 0), 2)
    return {
        "lifetime_income": lifetime_income,
        "lifetime_expenses": lifetime_expenses,
        "total_savings": round(lifetime_income - lifetime_expenses, 2),
    }


def _get_monthly_trends(user_id: int, fallback_budget: float) -> List[Dict[str, Any]]:
    """Fetch chronological monthly income, expenses, and budgets from Oracle."""
    tx_rows = execute_query(
        """
        SELECT
            TO_CHAR(transaction_date, 'YYYY-MM') AS month_key,
            NVL(SUM(CASE WHEN transaction_type = 'Income'  THEN amount ELSE 0 END), 0) AS income,
            NVL(SUM(CASE WHEN transaction_type = 'Expense' THEN amount ELSE 0 END), 0) AS expenses
        FROM transactions
        WHERE user_id = :user_id
        GROUP BY TO_CHAR(transaction_date, 'YYYY-MM')
        ORDER BY month_key ASC
        """,
        {"user_id": user_id},
    ) or []

    ob_rows = execute_query(
        """
        SELECT budget_month, monthly_budget
        FROM overall_budgets
        WHERE user_id = :user_id
        """,
        {"user_id": user_id},
    ) or []
    budget_map = {r["budget_month"]: round(float(r["monthly_budget"]), 2) for r in ob_rows}

    trends = []
    for row in tx_rows[-12:]:
        mkey = row["month_key"]
        try:
            short_label = datetime.strptime(mkey, "%Y-%m").strftime("%b %y")
            full_label = datetime.strptime(mkey, "%Y-%m").strftime("%B %Y")
        except ValueError:
            short_label = mkey
            full_label = mkey

        income = round(float(row["income"] or 0), 2)
        expenses = round(float(row["expenses"] or 0), 2)
        trends.append(
            {
                "month_key": mkey,
                "short_label": short_label,
                "label": full_label,
                "income": income,
                "expenses": expenses,
                "savings": round(income - expenses, 2),
                "budget": budget_map.get(mkey, fallback_budget),
            }
        )
    return trends


def get_dashboard_data(
    month: Optional[str] = None,
    user_id: Optional[int] = None,
) -> Dict[str, Any]:
    """Assemble full dashboard payload directly from Oracle Database & PL/SQL."""
    uid = resolve_user_id(user_id)
    selected_month = validate_month(month)

    overview = get_budget_overview(budget_month=selected_month, user_id=uid)
    savings_data = _get_total_savings(uid)
    monthly_trends = _get_monthly_trends(uid, overview["overall_budget"])
    available_months = _get_available_months(uid, selected_month)

    recent_res = list_transactions(
        {"user_id": uid, "month": selected_month, "sort": "date-desc"}
    )
    recent_transactions = (recent_res.get("transactions") or [])[:8]

    monthly_savings = round(overview["total_income"] - overview["total_expenses"], 2)
    savings_rate = (
        round((monthly_savings / overview["total_income"]) * 100, 2)
        if overview["total_income"] > 0
        else 0.0
    )

    return {
        "user_id": uid,
        "selected_month": selected_month,
        "available_months": available_months,
        "kpis": {
            "total_income": overview["total_income"],
            "total_expenses": overview["total_expenses"],
            "remaining_balance": overview["remaining_balance"],
            "monthly_budget": overview["overall_budget"],
            "budget_remaining": overview["overall_remaining"],
            "total_savings": savings_data["total_savings"],
            "monthly_savings": monthly_savings,
            "savings_rate": savings_rate,
            "income_count": overview["income_count"],
            "expense_count": overview["expense_count"],
            "budget_utilization_pct": overview["overall_utilization_pct"],
            "overall_alert_level": overview["overall_alert_level"],
            "overall_alert_message": overview["overall_alert_message"],
        },
        "categories": overview["categories"],
        "alerts": overview["alerts"],
        "monthly_trends": monthly_trends,
        "recent_transactions": recent_transactions,
    }
