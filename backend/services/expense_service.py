"""Expense Management service backed strictly by Oracle Database.

All SQL operations use parameterized bind variables (:param) to prevent SQL injection.
"""

from datetime import datetime
from decimal import Decimal, InvalidOperation
import math
from typing import Any, Dict, List, Optional

import oracledb

from backend.database import (
    DatabaseError,
    DatabaseQueryError,
    execute_query,
    get_connection,
)
from backend.services.categorizer import categorize_expense


class ValidationError(Exception):
    """Raised when client input fails business or schema validation."""


class NotFoundError(Exception):
    """Raised when a requested record does not exist in Oracle Database."""


VALID_TRANSACTION_TYPES = {"income": "Income", "expense": "Expense"}

SORT_CLAUSES = {
    "date-desc": "t.transaction_date DESC, t.transaction_id DESC",
    "date-asc": "t.transaction_date ASC, t.transaction_id ASC",
    "amount-desc": "t.amount DESC, t.transaction_id DESC",
    "amount-asc": "t.amount ASC, t.transaction_id ASC",
}


def resolve_user_id(user_id: Optional[int] = None) -> int:
    """Resolve and verify an existing user_id in Oracle USERS table."""
    if user_id is not None:
        try:
            uid = int(user_id)
        except (TypeError, ValueError) as exc:
            raise ValidationError("user_id must be a valid integer.") from exc
        if uid <= 0:
            raise ValidationError("user_id must be a positive integer.")

        row = execute_query(
            "SELECT user_id FROM users WHERE user_id = :user_id",
            {"user_id": uid},
            fetch_one=True,
        )
        if not row:
            raise NotFoundError(f"User with ID {uid} does not exist.")
        return int(row["user_id"])

    row = execute_query(
        "SELECT user_id FROM users ORDER BY user_id ASC FETCH FIRST 1 ROWS ONLY",
        fetch_one=True,
    )
    if not row:
        raise NotFoundError(
            "No users found in Oracle USERS table. Run database/sample_data.sql first."
        )
    return int(row["user_id"])


def list_categories(category_type: Optional[str] = None) -> List[Dict[str, Any]]:
    """Return categories from Oracle CATEGORIES table, optionally filtered by type."""
    sql = """
        SELECT category_id, category_name, category_type
        FROM categories
    """
    params: Dict[str, Any] = {}

    if category_type:
        normalized = VALID_TRANSACTION_TYPES.get(str(category_type).strip().lower())
        if not normalized:
            raise ValidationError("category_type must be 'Income' or 'Expense'.")
        sql += " WHERE category_type = :category_type"
        params["category_type"] = normalized

    sql += " ORDER BY category_type ASC, category_name ASC"
    rows = execute_query(sql, params)
    return [
        {
            "category_id": int(r["category_id"]),
            "category_name": r["category_name"],
            "category_type": r["category_type"],
        }
        for r in (rows or [])
    ]


def _resolve_category(
    category_id: Any,
    category_name: Optional[str],
    expected_type: str,
) -> Dict[str, Any]:
    """Verify category exists in Oracle and matches the transaction type."""
    row = None
    if category_id not in (None, ""):
        try:
            cid = int(category_id)
        except (TypeError, ValueError) as exc:
            raise ValidationError("category_id must be a valid integer.") from exc
        if cid <= 0:
            raise ValidationError("category_id must be a positive integer.")
        row = execute_query(
            """
            SELECT category_id, category_name, category_type
            FROM categories
            WHERE category_id = :category_id
            """,
            {"category_id": cid},
            fetch_one=True,
        )
    elif category_name and str(category_name).strip():
        row = execute_query(
            """
            SELECT category_id, category_name, category_type
            FROM categories
            WHERE LOWER(category_name) = LOWER(:category_name)
              AND category_type = :category_type
            """,
            {
                "category_name": str(category_name).strip(),
                "category_type": expected_type,
            },
            fetch_one=True,
        )
    else:
        raise ValidationError("Category is required.")

    if not row:
        raise ValidationError("Selected category was not found in the database.")

    if row["category_type"] != expected_type:
        raise ValidationError(
            f"Category '{row['category_name']}' is of type '{row['category_type']}' "
            f"and cannot be used for an '{expected_type}' transaction."
        )

    return {
        "category_id": int(row["category_id"]),
        "category_name": row["category_name"],
        "category_type": row["category_type"],
    }


def validate_transaction_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Validate and normalize transaction input fields."""
    if not isinstance(payload, dict):
        raise ValidationError("Request payload must be a JSON object.")

    # Description (also accept 'title' alias from older UI callers)
    raw_desc = payload.get("description")
    if raw_desc is None:
        raw_desc = payload.get("title")
    description = str(raw_desc or "").strip()
    if not description:
        raise ValidationError("Description is required and cannot be empty.")
    if len(description) > 255:
        raise ValidationError("Description must be 255 characters or fewer.")

    # Transaction Type
    raw_type = str(payload.get("transaction_type") or payload.get("type") or "").strip().lower()
    tx_type = VALID_TRANSACTION_TYPES.get(raw_type)
    if not tx_type:
        raise ValidationError("Transaction type must be 'Income' or 'Expense'.")

    # Amount (strictly > 0, finite, max 12 digits total / 2 decimals)
    raw_amount = payload.get("amount")
    if raw_amount in (None, ""):
        raise ValidationError("Amount is required.")
    if isinstance(raw_amount, bool):
        raise ValidationError("Amount must be a valid positive number.")
    try:
        dec_amount = Decimal(str(raw_amount).strip())
    except (InvalidOperation, ValueError) as exc:
        raise ValidationError("Amount must be a valid numeric value.") from exc

    if not dec_amount.is_finite() or math.isnan(float(dec_amount)):
        raise ValidationError("Amount must be a finite number.")
    if dec_amount <= Decimal("0"):
        raise ValidationError("Amount must be greater than zero. Zero or negative amounts are not allowed.")
    if dec_amount > Decimal("9999999999.99"):
        raise ValidationError("Amount exceeds maximum allowed limit.")

    normalized_amount = float(dec_amount.quantize(Decimal("0.01")))

    # Date (YYYY-MM-DD)
    raw_date = str(payload.get("transaction_date") or payload.get("date") or "").strip()
    if not raw_date:
        raise ValidationError("Transaction date is required (YYYY-MM-DD).")
    try:
        parsed_date = datetime.strptime(raw_date, "%Y-%m-%d").date()
    except ValueError as exc:
        raise ValidationError("Transaction date must be a valid date in YYYY-MM-DD format.") from exc

    # Category (use explicit user selection if given; otherwise auto-categorize Expense descriptions)
    raw_cat_id = payload.get("category_id")
    raw_cat_name = payload.get("category_name") or payload.get("category")

    if raw_cat_id in (None, "") and not (raw_cat_name and str(raw_cat_name).strip()):
        if tx_type == "Expense":
            suggestion = categorize_expense(description, list_categories("Expense"))
            if suggestion.get("category_id"):
                raw_cat_id = suggestion["category_id"]
            else:
                raise ValidationError(
                    "Could not auto-categorize this description. Please select a category manually."
                )
        else:
            raise ValidationError("Category is required.")

    category = _resolve_category(raw_cat_id, raw_cat_name, tx_type)

    user_id = resolve_user_id(payload.get("user_id"))

    return {
        "user_id": user_id,
        "category_id": category["category_id"],
        "category_name": category["category_name"],
        "amount": normalized_amount,
        "transaction_type": tx_type,
        "description": description,
        "transaction_date": parsed_date.strftime("%Y-%m-%d"),
    }


def _format_tx_row(row: Dict[str, Any]) -> Dict[str, Any]:
    """Serialize an Oracle transaction row to a JSON-safe dictionary."""
    tx_date = row["transaction_date"]
    if hasattr(tx_date, "strftime"):
        date_str = tx_date.strftime("%Y-%m-%d")
    else:
        date_str = str(tx_date)[:10]

    return {
        "transaction_id": int(row["transaction_id"]),
        "user_id": int(row["user_id"]),
        "category_id": int(row["category_id"]),
        "category_name": row["category_name"],
        "amount": float(row["amount"]),
        "transaction_type": row["transaction_type"],
        "description": row["description"],
        "transaction_date": date_str,
    }


def get_transaction(transaction_id: int) -> Dict[str, Any]:
    """Fetch a single transaction by ID from Oracle Database."""
    if transaction_id <= 0:
        raise ValidationError("transaction_id must be a positive integer.")

    row = execute_query(
        """
        SELECT
            t.transaction_id,
            t.user_id,
            t.category_id,
            c.category_name,
            t.amount,
            t.transaction_type,
            t.description,
            t.transaction_date
        FROM transactions t
        JOIN categories c ON t.category_id = c.category_id
        WHERE t.transaction_id = :transaction_id
        """,
        {"transaction_id": transaction_id},
        fetch_one=True,
    )
    if not row:
        raise NotFoundError(f"Transaction #{transaction_id} was not found.")
    return _format_tx_row(row)


def create_transaction(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Validate and insert a new Income or Expense transaction into Oracle."""
    data = validate_transaction_payload(payload)

    with get_connection() as conn:
        try:
            with conn.cursor() as cursor:
                out_id = cursor.var(oracledb.NUMBER)
                cursor.execute(
                    """
                    INSERT INTO transactions (
                        transaction_id,
                        user_id,
                        category_id,
                        amount,
                        transaction_type,
                        description,
                        transaction_date
                    )
                    VALUES (
                        seq_transactions_id.NEXTVAL,
                        :user_id,
                        :category_id,
                        :amount,
                        :transaction_type,
                        :description,
                        TO_DATE(:transaction_date, 'YYYY-MM-DD')
                    )
                    RETURNING transaction_id INTO :out_id
                    """,
                    {
                        "user_id": data["user_id"],
                        "category_id": data["category_id"],
                        "amount": data["amount"],
                        "transaction_type": data["transaction_type"],
                        "description": data["description"],
                        "transaction_date": data["transaction_date"],
                        "out_id": out_id,
                    },
                )
                created_id = int(out_id.getvalue()[0])
            conn.commit()
        except oracledb.Error as exc:
            conn.rollback()
            raise DatabaseQueryError(f"Failed to create transaction: {exc}") from exc

    return get_transaction(created_id)


def update_transaction(transaction_id: int, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Validate and update an existing transaction in Oracle."""
    if transaction_id <= 0:
        raise ValidationError("transaction_id must be a positive integer.")

    # Ensure target record exists before updating
    get_transaction(transaction_id)
    data = validate_transaction_payload(payload)

    with get_connection() as conn:
        try:
            with conn.cursor() as cursor:
                cursor.execute(
                    """
                    UPDATE transactions
                    SET category_id = :category_id,
                        amount = :amount,
                        transaction_type = :transaction_type,
                        description = :description,
                        transaction_date = TO_DATE(:transaction_date, 'YYYY-MM-DD')
                    WHERE transaction_id = :transaction_id
                    """,
                    {
                        "category_id": data["category_id"],
                        "amount": data["amount"],
                        "transaction_type": data["transaction_type"],
                        "description": data["description"],
                        "transaction_date": data["transaction_date"],
                        "transaction_id": transaction_id,
                    },
                )
                if cursor.rowcount == 0:
                    raise NotFoundError(f"Transaction #{transaction_id} was not found.")
            conn.commit()
        except NotFoundError:
            conn.rollback()
            raise
        except oracledb.Error as exc:
            conn.rollback()
            raise DatabaseQueryError(f"Failed to update transaction #{transaction_id}: {exc}") from exc

    return get_transaction(transaction_id)


def delete_transaction(transaction_id: int) -> None:
    """Delete a transaction by ID from Oracle Database."""
    if transaction_id <= 0:
        raise ValidationError("transaction_id must be a positive integer.")

    with get_connection() as conn:
        try:
            with conn.cursor() as cursor:
                cursor.execute(
                    "DELETE FROM transactions WHERE transaction_id = :transaction_id",
                    {"transaction_id": transaction_id},
                )
                if cursor.rowcount == 0:
                    raise NotFoundError(f"Transaction #{transaction_id} was not found.")
            conn.commit()
        except NotFoundError:
            conn.rollback()
            raise
        except oracledb.Error as exc:
            conn.rollback()
            raise DatabaseQueryError(f"Failed to delete transaction #{transaction_id}: {exc}") from exc


def list_transactions(filters: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Query transactions with parameterized search and date/month/category/type filters."""
    filters = filters or {}
    conditions = ["1 = 1"]
    params: Dict[str, Any] = {}

    user_id = filters.get("user_id")
    if user_id not in (None, "", "all"):
        params["user_id"] = resolve_user_id(user_id)
        conditions.append("t.user_id = :user_id")

    search = str(filters.get("search") or "").strip()
    if search:
        escaped = search.lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        params["search"] = f"%{escaped}%"
        conditions.append(
            "(LOWER(t.description) LIKE :search ESCAPE '\\' "
            "OR LOWER(c.category_name) LIKE :search ESCAPE '\\')"
        )

    tx_date = str(filters.get("date") or "").strip()
    if tx_date:
        try:
            datetime.strptime(tx_date, "%Y-%m-%d")
        except ValueError as exc:
            raise ValidationError("Date filter must be in YYYY-MM-DD format.") from exc
        params["tx_date"] = tx_date
        conditions.append("TRUNC(t.transaction_date) = TO_DATE(:tx_date, 'YYYY-MM-DD')")

    month = str(filters.get("month") or "").strip()
    if month and month.lower() != "all":
        try:
            datetime.strptime(month, "%Y-%m")
        except ValueError as exc:
            raise ValidationError("Month filter must be in YYYY-MM format.") from exc
        params["tx_month"] = month
        conditions.append("TO_CHAR(t.transaction_date, 'YYYY-MM') = :tx_month")

    category_id = filters.get("category_id")
    if category_id not in (None, "", "all"):
        try:
            cid = int(category_id)
        except (TypeError, ValueError) as exc:
            raise ValidationError("category_id filter must be an integer.") from exc
        params["category_id"] = cid
        conditions.append("t.category_id = :category_id")

    tx_type = str(filters.get("type") or filters.get("transaction_type") or "").strip()
    if tx_type and tx_type.lower() != "all":
        normalized_type = VALID_TRANSACTION_TYPES.get(tx_type.lower())
        if not normalized_type:
            raise ValidationError("Transaction type filter must be 'Income' or 'Expense'.")
        params["tx_type"] = normalized_type
        conditions.append("t.transaction_type = :tx_type")

    sort_key = str(filters.get("sort") or "date-desc").strip()
    order_by = SORT_CLAUSES.get(sort_key, SORT_CLAUSES["date-desc"])

    sql = f"""
        SELECT
            t.transaction_id,
            t.user_id,
            t.category_id,
            c.category_name,
            t.amount,
            t.transaction_type,
            t.description,
            t.transaction_date
        FROM transactions t
        JOIN categories c ON t.category_id = c.category_id
        WHERE {' AND '.join(conditions)}
        ORDER BY {order_by}
    """

    rows = execute_query(sql, params) or []
    transactions = [_format_tx_row(r) for r in rows]

    total_income = round(
        sum(t["amount"] for t in transactions if t["transaction_type"] == "Income"), 2
    )
    total_expenses = round(
        sum(t["amount"] for t in transactions if t["transaction_type"] == "Expense"), 2
    )

    return {
        "transactions": transactions,
        "summary": {
            "count": len(transactions),
            "total_income": total_income,
            "total_expenses": total_expenses,
            "net_balance": round(total_income - total_expenses, 2),
        },
    }
