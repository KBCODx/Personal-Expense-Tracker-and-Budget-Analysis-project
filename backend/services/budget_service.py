"""Budget Management service integrating Python Flask with Oracle PL/SQL.

Invokes the Oracle PL/SQL stored procedure CHECK_BUDGET, function
GET_REMAINING_BUDGET, and upsert procedures SET_CATEGORY_BUDGET / SET_OVERALL_BUDGET.
"""

from datetime import datetime
from decimal import Decimal, InvalidOperation
import math
from typing import Any, Dict, List, Optional

import oracledb

from backend.database import DatabaseQueryError, execute_query, get_connection
from backend.services.expense_service import (
    NotFoundError,
    ValidationError,
    list_categories,
    resolve_user_id,
)


def validate_month(budget_month: Optional[str]) -> str:
    """Validate YYYY-MM budget month or default to the current month."""
    if not budget_month or not str(budget_month).strip():
        return datetime.now().strftime("%Y-%m")
    month = str(budget_month).strip()
    try:
        datetime.strptime(month, "%Y-%m")
    except ValueError as exc:
        raise ValidationError("budget_month must be in YYYY-MM format.") from exc
    return month


def validate_positive_amount(raw_value: Any, field_name: str = "Budget limit") -> float:
    """Validate that a numeric monetary limit is strictly greater than zero."""
    if raw_value in (None, "") or isinstance(raw_value, bool):
        raise ValidationError(f"{field_name} is required.")
    try:
        dec = Decimal(str(raw_value).strip())
    except (InvalidOperation, ValueError) as exc:
        raise ValidationError(f"{field_name} must be a valid number.") from exc

    if not dec.is_finite() or math.isnan(float(dec)):
        raise ValidationError(f"{field_name} must be finite.")
    if dec <= Decimal("0"):
        raise ValidationError(f"{field_name} must be greater than zero.")
    if dec > Decimal("9999999999.99"):
        raise ValidationError(f"{field_name} exceeds maximum allowed limit.")

    return float(dec.quantize(Decimal("0.01")))


def get_remaining_budget_fn(
    user_id: int,
    category_id: int,
    budget_month: Optional[str] = None,
) -> float:
    """Call Oracle PL/SQL function GET_REMAINING_BUDGET."""
    month = validate_month(budget_month)
    with get_connection() as conn:
        try:
            with conn.cursor() as cursor:
                result = cursor.callfunc(
                    "GET_REMAINING_BUDGET",
                    oracledb.NUMBER,
                    [int(user_id), int(category_id), month],
                )
                return float(result or 0.0)
        except oracledb.Error as exc:
            raise DatabaseQueryError(
                f"PL/SQL function GET_REMAINING_BUDGET failed: {exc}"
            ) from exc


def check_budget(
    user_id: int,
    category_id: int,
    budget_month: Optional[str] = None,
) -> Dict[str, Any]:
    """Call Oracle PL/SQL stored procedure CHECK_BUDGET and return threshold alerts."""
    month = validate_month(budget_month)
    if int(category_id) <= 0:
        raise ValidationError("category_id must be a positive integer.")

    with get_connection() as conn:
        try:
            with conn.cursor() as cursor:
                out_spent = cursor.var(oracledb.NUMBER)
                out_limit = cursor.var(oracledb.NUMBER)
                out_remaining = cursor.var(oracledb.NUMBER)
                out_pct = cursor.var(oracledb.NUMBER)
                out_level = cursor.var(oracledb.STRING, 50)
                out_message = cursor.var(oracledb.STRING, 500)

                cursor.callproc(
                    "CHECK_BUDGET",
                    [
                        int(user_id),
                        int(category_id),
                        out_spent,
                        out_limit,
                        out_remaining,
                        out_pct,
                        out_level,
                        out_message,
                        month,
                    ],
                )

                return {
                    "user_id": int(user_id),
                    "category_id": int(category_id),
                    "budget_month": month,
                    "total_spent": round(float(out_spent.getvalue() or 0), 2),
                    "monthly_limit": round(float(out_limit.getvalue() or 0), 2),
                    "remaining_budget": round(float(out_remaining.getvalue() or 0), 2),
                    "utilization_pct": round(float(out_pct.getvalue() or 0), 2),
                    "alert_level": out_level.getvalue() or "OK",
                    "alert_message": out_message.getvalue() or "",
                }
        except oracledb.Error as exc:
            raise DatabaseQueryError(f"PL/SQL procedure CHECK_BUDGET failed: {exc}") from exc


def set_overall_budget(
    monthly_budget: Any,
    budget_month: Optional[str] = None,
    user_id: Optional[int] = None,
) -> Dict[str, Any]:
    """Set or update the overall monthly budget via PL/SQL SET_OVERALL_BUDGET."""
    uid = resolve_user_id(user_id)
    month = validate_month(budget_month)
    amount = validate_positive_amount(monthly_budget, "Monthly budget")

    with get_connection() as conn:
        try:
            with conn.cursor() as cursor:
                cursor.callproc("SET_OVERALL_BUDGET", [uid, amount, month])
            conn.commit()
        except oracledb.Error as exc:
            conn.rollback()
            raise DatabaseQueryError(
                f"PL/SQL procedure SET_OVERALL_BUDGET failed: {exc}"
            ) from exc

    return {
        "user_id": uid,
        "budget_month": month,
        "monthly_budget": amount,
    }


def set_category_budget(
    category_id: Any,
    monthly_limit: Any,
    budget_month: Optional[str] = None,
    user_id: Optional[int] = None,
) -> Dict[str, Any]:
    """Set or update a category-wise limit via PL/SQL SET_CATEGORY_BUDGET and run CHECK_BUDGET."""
    uid = resolve_user_id(user_id)
    month = validate_month(budget_month)
    amount = validate_positive_amount(monthly_limit, "Category monthly limit")

    try:
        cid = int(category_id)
    except (TypeError, ValueError) as exc:
        raise ValidationError("category_id must be a valid integer.") from exc
    if cid <= 0:
        raise ValidationError("category_id must be a positive integer.")

    cat_row = execute_query(
        "SELECT category_id, category_name, category_type FROM categories WHERE category_id = :cid",
        {"cid": cid},
        fetch_one=True,
    )
    if not cat_row:
        raise NotFoundError(f"Category #{cid} was not found.")
    if cat_row["category_type"] != "Expense":
        raise ValidationError("Budgets can only be assigned to Expense categories.")

    with get_connection() as conn:
        try:
            with conn.cursor() as cursor:
                cursor.callproc("SET_CATEGORY_BUDGET", [uid, cid, amount, month])
            conn.commit()
        except oracledb.Error as exc:
            conn.rollback()
            raise DatabaseQueryError(
                f"PL/SQL procedure SET_CATEGORY_BUDGET failed: {exc}"
            ) from exc

    status = check_budget(uid, cid, month)
    status["category_name"] = cat_row["category_name"]
    return status


def get_budget_overview(
    budget_month: Optional[str] = None,
    user_id: Optional[int] = None,
) -> Dict[str, Any]:
    """Build complete budget overview & dashboard alerts powered by Oracle SQL & PL/SQL."""
    uid = resolve_user_id(user_id)
    month = validate_month(budget_month)

    # Monthly income and expenses
    totals_row = execute_query(
        """
        SELECT
            NVL(SUM(CASE WHEN transaction_type = 'Income'  THEN amount ELSE 0 END), 0) AS total_income,
            NVL(SUM(CASE WHEN transaction_type = 'Expense' THEN amount ELSE 0 END), 0) AS total_expenses,
            SUM(CASE WHEN transaction_type = 'Income'  THEN 1 ELSE 0 END) AS income_count,
            SUM(CASE WHEN transaction_type = 'Expense' THEN 1 ELSE 0 END) AS expense_count
        FROM transactions
        WHERE user_id = :user_id
          AND TO_CHAR(transaction_date, 'YYYY-MM') = :budget_month
        """,
        {"user_id": uid, "budget_month": month},
        fetch_one=True,
    ) or {}

    total_income = round(float(totals_row.get("total_income") or 0), 2)
    total_expenses = round(float(totals_row.get("total_expenses") or 0), 2)
    remaining_balance = round(total_income - total_expenses, 2)

    # Evaluate every Expense category via Oracle PL/SQL CHECK_BUDGET
    expense_categories = list_categories("Expense")
    category_statuses: List[Dict[str, Any]] = []
    alerts: List[Dict[str, Any]] = []

    for cat in expense_categories:
        status = check_budget(uid, cat["category_id"], month)
        status["category_name"] = cat["category_name"]
        category_statuses.append(status)

        if status["alert_level"] in ("WARNING", "EXCEEDED"):
            alerts.append(
                {
                    "scope": "category",
                    "category_id": cat["category_id"],
                    "category_name": cat["category_name"],
                    "alert_level": status["alert_level"],
                    "utilization_pct": status["utilization_pct"],
                    "total_spent": status["total_spent"],
                    "monthly_limit": status["monthly_limit"],
                    "remaining_budget": status["remaining_budget"],
                    "message": status["alert_message"],
                }
            )

    sum_category_limits = round(
        sum(item["monthly_limit"] for item in category_statuses), 2
    )

    # Fetch overall monthly budget cap (fallback to sum of category limits if not explicitly saved)
    ob_row = execute_query(
        """
        SELECT monthly_budget
        FROM overall_budgets
        WHERE user_id = :user_id
          AND budget_month = :budget_month
        """,
        {"user_id": uid, "budget_month": month},
        fetch_one=True,
    )
    overall_budget = (
        round(float(ob_row["monthly_budget"]), 2)
        if ob_row
        else sum_category_limits
    )

    overall_remaining = round(overall_budget - total_expenses, 2)
    overall_pct = (
        round((total_expenses / overall_budget) * 100, 2)
        if overall_budget > 0
        else 0.0
    )

    if overall_budget <= 0:
        overall_level = "NO_BUDGET"
        overall_message = f"No overall monthly budget configured for {month}."
    elif overall_pct > 100:
        overall_level = "EXCEEDED"
        overall_message = (
            f"Critical Alert: Monthly expenses ({total_expenses:,.2f}) exceeded your "
            f"{overall_budget:,.2f} budget ({overall_pct:.1f}% used)."
        )
    elif overall_pct >= 80:
        overall_level = "WARNING"
        overall_message = (
            f"Warning: Monthly expenses have reached {overall_pct:.1f}% "
            f"({total_expenses:,.2f} of {overall_budget:,.2f})."
        )
    else:
        overall_level = "OK"
        overall_message = (
            f"On track: {overall_pct:.1f}% of your {overall_budget:,.2f} monthly budget used."
        )

    alerts.sort(key=lambda a: a["utilization_pct"], reverse=True)

    return {
        "user_id": uid,
        "budget_month": month,
        "total_income": total_income,
        "total_expenses": total_expenses,
        "remaining_balance": remaining_balance,
        "income_count": int(totals_row.get("income_count") or 0),
        "expense_count": int(totals_row.get("expense_count") or 0),
        "overall_budget": overall_budget,
        "overall_remaining": overall_remaining,
        "overall_utilization_pct": overall_pct,
        "overall_alert_level": overall_level,
        "overall_alert_message": overall_message,
        "sum_category_limits": sum_category_limits,
        "categories": category_statuses,
        "alerts": alerts,
    }
