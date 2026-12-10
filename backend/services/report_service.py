"""Reports and Expense Analysis service using Oracle SQL aggregations and pandas."""

from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

import pandas as pd

from backend.database import execute_query
from backend.services.expense_service import ValidationError, resolve_user_id

VALID_EXPORT_TYPES = {
    "monthly",
    "yearly",
    "category",
    "income_vs_expense",
    "budget_utilization",
}


def _validate_date_range(
    start_date: Optional[str],
    end_date: Optional[str],
) -> Tuple[Optional[str], Optional[str]]:
    """Validate optional YYYY-MM-DD date range bounds."""
    s_clean = str(start_date).strip() if start_date else None
    e_clean = str(end_date).strip() if end_date else None

    s_parsed = None
    e_parsed = None

    if s_clean:
        try:
            s_parsed = datetime.strptime(s_clean, "%Y-%m-%d").date()
        except ValueError as exc:
            raise ValidationError("start_date must be in YYYY-MM-DD format.") from exc

    if e_clean:
        try:
            e_parsed = datetime.strptime(e_clean, "%Y-%m-%d").date()
        except ValueError as exc:
            raise ValidationError("end_date must be in YYYY-MM-DD format.") from exc

    if s_parsed and e_parsed and s_parsed > e_parsed:
        raise ValidationError("start_date cannot be after end_date.")

    return (
        s_parsed.strftime("%Y-%m-%d") if s_parsed else None,
        e_parsed.strftime("%Y-%m-%d") if e_parsed else None,
    )


def _build_date_clause(
    start_date: Optional[str],
    end_date: Optional[str],
    params: Dict[str, Any],
) -> str:
    """Build parameterized Oracle SQL date filter predicates."""
    clauses = []
    if start_date:
        params["start_date"] = start_date
        clauses.append("TRUNC(transaction_date) >= TO_DATE(:start_date, 'YYYY-MM-DD')")
    if end_date:
        params["end_date"] = end_date
        clauses.append("TRUNC(transaction_date) <= TO_DATE(:end_date, 'YYYY-MM-DD')")
    return (" AND " + " AND ".join(clauses)) if clauses else ""


def _build_budget_month_clause(
    start_date: Optional[str],
    end_date: Optional[str],
    params: Dict[str, Any],
) -> str:
    """Build parameterized budget_month range filter matching the selected date window."""
    clauses = []
    if start_date:
        params["start_month"] = start_date[:7]
        clauses.append("budget_month >= :start_month")
    if end_date:
        params["end_month"] = end_date[:7]
        clauses.append("budget_month <= :end_month")
    return (" AND " + " AND ".join(clauses)) if clauses else ""


def _fetch_monthly_aggregation(
    user_id: int,
    start_date: Optional[str],
    end_date: Optional[str],
) -> List[Dict[str, Any]]:
    params: Dict[str, Any] = {"user_id": user_id}
    date_sql = _build_date_clause(start_date, end_date, params)
    sql = f"""
        SELECT
            TO_CHAR(transaction_date, 'YYYY-MM') AS month_key,
            TO_CHAR(transaction_date, 'Mon YYYY') AS month_label,
            NVL(SUM(CASE WHEN transaction_type = 'Income'  THEN amount ELSE 0 END), 0) AS income,
            NVL(SUM(CASE WHEN transaction_type = 'Expense' THEN amount ELSE 0 END), 0) AS expenses,
            COUNT(*) AS transaction_count
        FROM transactions
        WHERE user_id = :user_id
        {date_sql}
        GROUP BY TO_CHAR(transaction_date, 'YYYY-MM'), TO_CHAR(transaction_date, 'Mon YYYY')
        ORDER BY month_key ASC
    """
    return execute_query(sql, params) or []


def _fetch_yearly_aggregation(
    user_id: int,
    start_date: Optional[str],
    end_date: Optional[str],
) -> List[Dict[str, Any]]:
    params: Dict[str, Any] = {"user_id": user_id}
    date_sql = _build_date_clause(start_date, end_date, params)
    sql = f"""
        SELECT
            TO_CHAR(transaction_date, 'YYYY') AS report_year,
            NVL(SUM(CASE WHEN transaction_type = 'Income'  THEN amount ELSE 0 END), 0) AS income,
            NVL(SUM(CASE WHEN transaction_type = 'Expense' THEN amount ELSE 0 END), 0) AS expenses,
            COUNT(*) AS transaction_count
        FROM transactions
        WHERE user_id = :user_id
        {date_sql}
        GROUP BY TO_CHAR(transaction_date, 'YYYY')
        ORDER BY report_year ASC
    """
    return execute_query(sql, params) or []


def _fetch_category_aggregation(
    user_id: int,
    start_date: Optional[str],
    end_date: Optional[str],
) -> List[Dict[str, Any]]:
    params: Dict[str, Any] = {"user_id": user_id}
    tx_date_sql = _build_date_clause(start_date, end_date, params)
    budget_month_sql = _build_budget_month_clause(start_date, end_date, params)

    sql = f"""
        SELECT
            c.category_id,
            c.category_name,
            NVL(tx_agg.total_spent, 0) AS total_spent,
            NVL(tx_agg.tx_count, 0) AS tx_count,
            NVL(b_agg.budgeted_amount, 0) AS budgeted_amount
        FROM categories c
        LEFT JOIN (
            SELECT
                category_id,
                SUM(amount) AS total_spent,
                COUNT(*) AS tx_count
            FROM transactions
            WHERE user_id = :user_id
              AND transaction_type = 'Expense'
              {tx_date_sql}
            GROUP BY category_id
        ) tx_agg ON c.category_id = tx_agg.category_id
        LEFT JOIN (
            SELECT
                category_id,
                SUM(monthly_limit) AS budgeted_amount
            FROM budgets
            WHERE user_id = :user_id
              {budget_month_sql}
            GROUP BY category_id
        ) b_agg ON c.category_id = b_agg.category_id
        WHERE c.category_type = 'Expense'
        ORDER BY total_spent DESC, c.category_name ASC
    """
    return execute_query(sql, params) or []


def _process_monthly_dataframe(rows: List[Dict[str, Any]]) -> pd.DataFrame:
    if not rows:
        return pd.DataFrame(
            columns=[
                "month_key",
                "month_label",
                "income",
                "expenses",
                "savings",
                "savings_rate_pct",
                "transaction_count",
            ]
        )

    df = pd.DataFrame(rows)
    df["income"] = pd.to_numeric(df["income"], errors="coerce").fillna(0.0).round(2)
    df["expenses"] = pd.to_numeric(df["expenses"], errors="coerce").fillna(0.0).round(2)
    df["transaction_count"] = pd.to_numeric(df["transaction_count"], errors="coerce").fillna(0).astype(int)
    df["savings"] = (df["income"] - df["expenses"]).round(2)
    df["savings_rate_pct"] = df.apply(
        lambda r: round((r["savings"] / r["income"]) * 100, 2) if r["income"] > 0 else 0.0,
        axis=1,
    )
    return df


def _process_yearly_dataframe(rows: List[Dict[str, Any]]) -> pd.DataFrame:
    if not rows:
        return pd.DataFrame(
            columns=[
                "report_year",
                "income",
                "expenses",
                "savings",
                "savings_rate_pct",
                "transaction_count",
            ]
        )

    df = pd.DataFrame(rows)
    df["income"] = pd.to_numeric(df["income"], errors="coerce").fillna(0.0).round(2)
    df["expenses"] = pd.to_numeric(df["expenses"], errors="coerce").fillna(0.0).round(2)
    df["transaction_count"] = pd.to_numeric(df["transaction_count"], errors="coerce").fillna(0).astype(int)
    df["savings"] = (df["income"] - df["expenses"]).round(2)
    df["savings_rate_pct"] = df.apply(
        lambda r: round((r["savings"] / r["income"]) * 100, 2) if r["income"] > 0 else 0.0,
        axis=1,
    )
    return df


def _process_category_dataframe(rows: List[Dict[str, Any]], total_expenses: float) -> pd.DataFrame:
    if not rows:
        return pd.DataFrame(
            columns=[
                "category_id",
                "category_name",
                "total_spent",
                "share_of_spend_pct",
                "tx_count",
                "budgeted_amount",
                "variance",
                "utilization_pct",
                "status",
            ]
        )

    df = pd.DataFrame(rows)
    df["category_id"] = pd.to_numeric(df["category_id"], errors="coerce").fillna(0).astype(int)
    df["total_spent"] = pd.to_numeric(df["total_spent"], errors="coerce").fillna(0.0).round(2)
    df["tx_count"] = pd.to_numeric(df["tx_count"], errors="coerce").fillna(0).astype(int)
    df["budgeted_amount"] = pd.to_numeric(df["budgeted_amount"], errors="coerce").fillna(0.0).round(2)

    df["share_of_spend_pct"] = df["total_spent"].apply(
        lambda v: round((v / total_expenses) * 100, 2) if total_expenses > 0 else 0.0
    )
    df["variance"] = (df["budgeted_amount"] - df["total_spent"]).round(2)
    df["utilization_pct"] = df.apply(
        lambda r: round((r["total_spent"] / r["budgeted_amount"]) * 100, 2)
        if r["budgeted_amount"] > 0
        else 0.0,
        axis=1,
    )

    def _status(row: pd.Series) -> str:
        if row["budgeted_amount"] <= 0:
            return "NO BUDGET"
        if row["utilization_pct"] > 100:
            return "OVER BUDGET"
        if row["utilization_pct"] >= 80:
            return "WARNING (>=80%)"
        return "ON TRACK"

    df["status"] = df.apply(_status, axis=1)
    df = df.sort_values(by=["total_spent", "category_name"], ascending=[False, True]).reset_index(drop=True)
    return df


def get_reports_analysis(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    user_id: Optional[int] = None,
) -> Dict[str, Any]:
    """Generate comprehensive financial reports using Oracle SQL + pandas."""
    uid = resolve_user_id(user_id)
    s_date, e_date = _validate_date_range(start_date, end_date)

    monthly_rows = _fetch_monthly_aggregation(uid, s_date, e_date)
    yearly_rows = _fetch_yearly_aggregation(uid, s_date, e_date)
    category_rows = _fetch_category_aggregation(uid, s_date, e_date)

    df_monthly = _process_monthly_dataframe(monthly_rows)
    df_yearly = _process_yearly_dataframe(yearly_rows)

    total_income = round(float(df_monthly["income"].sum()), 2) if not df_monthly.empty else 0.0
    total_expenses = round(float(df_monthly["expenses"].sum()), 2) if not df_monthly.empty else 0.0
    total_savings = round(total_income - total_expenses, 2)
    savings_rate_pct = round((total_savings / total_income) * 100, 2) if total_income > 0 else 0.0
    avg_monthly_expenses = round(float(df_monthly["expenses"].mean()), 2) if not df_monthly.empty else 0.0
    avg_monthly_income = round(float(df_monthly["income"].mean()), 2) if not df_monthly.empty else 0.0

    df_cat = _process_category_dataframe(category_rows, total_expenses)
    total_budgeted = round(float(df_cat["budgeted_amount"].sum()), 2) if not df_cat.empty else 0.0
    overall_utilization_pct = (
        round((total_expenses / total_budgeted) * 100, 2) if total_budgeted > 0 else 0.0
    )

    highest_category = None
    if not df_cat.empty and float(df_cat.iloc[0]["total_spent"]) > 0:
        top = df_cat.iloc[0]
        highest_category = {
            "category_name": str(top["category_name"]),
            "total_spent": float(top["total_spent"]),
            "share_of_spend_pct": float(top["share_of_spend_pct"]),
        }

    return {
        "user_id": uid,
        "filters": {
            "start_date": s_date,
            "end_date": e_date,
            "months_count": int(len(df_monthly)),
        },
        "highlights": {
            "total_income": total_income,
            "total_expenses": total_expenses,
            "total_savings": total_savings,
            "savings_rate_pct": savings_rate_pct,
            "average_monthly_expenses": avg_monthly_expenses,
            "average_monthly_income": avg_monthly_income,
            "highest_spending_category": highest_category,
            "total_budgeted": total_budgeted,
            "budget_variance": round(total_budgeted - total_expenses, 2),
            "overall_budget_utilization_pct": overall_utilization_pct,
        },
        "monthly_report": df_monthly.to_dict(orient="records"),
        "yearly_report": df_yearly.to_dict(orient="records"),
        "category_report": df_cat.to_dict(orient="records"),
    }


def export_report_csv(
    report_type: str = "category",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    user_id: Optional[int] = None,
) -> Tuple[str, str]:
    """Build a CSV export string using pandas for the requested report type."""
    rtype = str(report_type or "category").strip().lower()
    if rtype not in VALID_EXPORT_TYPES:
        raise ValidationError(
            f"Unsupported report type '{rtype}'. Choose from: {', '.join(sorted(VALID_EXPORT_TYPES))}."
        )

    analysis = get_reports_analysis(start_date=start_date, end_date=end_date, user_id=user_id)

    if rtype in ("monthly", "income_vs_expense"):
        df = pd.DataFrame(analysis["monthly_report"])
        filename = "fintrack_monthly_income_vs_expense_report.csv"
    elif rtype == "yearly":
        df = pd.DataFrame(analysis["yearly_report"])
        filename = "fintrack_yearly_expense_report.csv"
    elif rtype == "budget_utilization":
        df = pd.DataFrame(analysis["category_report"])
        if not df.empty:
            df = df[
                [
                    "category_name",
                    "budgeted_amount",
                    "total_spent",
                    "variance",
                    "utilization_pct",
                    "status",
                ]
            ]
        filename = "fintrack_budget_utilization_report.csv"
    else:
        df = pd.DataFrame(analysis["category_report"])
        filename = "fintrack_category_spending_report.csv"

    return filename, df.to_csv(index=False)
