"""Flask routes for Expense & Income Management."""

from flask import Blueprint, jsonify, request

from backend.services.categorizer import categorize_expense
from backend.services.expense_service import (
    NotFoundError,
    ValidationError,
    create_transaction,
    delete_transaction,
    get_transaction,
    list_categories,
    list_transactions,
    update_transaction,
)

expense_bp = Blueprint("expense_bp", __name__)


@expense_bp.route("/api/transactions/categorize", methods=["POST", "GET"])
def api_categorize_expense():
    """Suggest an expense category from a transaction description using keyword rules."""
    if request.method == "POST":
        payload = request.get_json(silent=True) or {}
        description = payload.get("description", "")
    else:
        description = request.args.get("description", "")

    categories = list_categories("Expense")
    result = categorize_expense(description, categories)
    return jsonify({"success": True, **result}), 200


@expense_bp.route("/api/categories", methods=["GET"])
def api_get_categories():
    """Return Income/Expense categories stored in Oracle Database."""
    try:
        category_type = request.args.get("type")
        categories = list_categories(category_type=category_type)
        return jsonify({"success": True, "categories": categories}), 200
    except ValidationError as exc:
        return jsonify({"success": False, "message": str(exc)}), 400


@expense_bp.route("/api/transactions", methods=["GET"])
def api_list_transactions():
    """List, search, and filter transactions from Oracle Database."""
    try:
        filters = {
            "search": request.args.get("search"),
            "date": request.args.get("date"),
            "month": request.args.get("month"),
            "category_id": request.args.get("category_id"),
            "type": request.args.get("type"),
            "sort": request.args.get("sort"),
            "user_id": request.args.get("user_id"),
        }
        result = list_transactions(filters)
        return jsonify({"success": True, **result}), 200
    except ValidationError as exc:
        return jsonify({"success": False, "message": str(exc)}), 400


@expense_bp.route("/api/transactions", methods=["POST"])
def api_create_transaction():
    """Create a new Income or Expense transaction in Oracle Database."""
    payload = request.get_json(silent=True)
    if payload is None:
        return jsonify({"success": False, "message": "Invalid or missing JSON request body."}), 400

    try:
        created = create_transaction(payload)
        return (
            jsonify(
                {
                    "success": True,
                    "message": f"{created['transaction_type']} '{created['description']}' added successfully.",
                    "transaction": created,
                }
            ),
            201,
        )
    except ValidationError as exc:
        return jsonify({"success": False, "message": str(exc)}), 400
    except NotFoundError as exc:
        return jsonify({"success": False, "message": str(exc)}), 404


@expense_bp.route("/api/transactions/<int:transaction_id>", methods=["GET"])
def api_get_transaction(transaction_id: int):
    """Fetch a single transaction by ID."""
    try:
        tx = get_transaction(transaction_id)
        return jsonify({"success": True, "transaction": tx}), 200
    except ValidationError as exc:
        return jsonify({"success": False, "message": str(exc)}), 400
    except NotFoundError as exc:
        return jsonify({"success": False, "message": str(exc)}), 404


@expense_bp.route("/api/transactions/<int:transaction_id>", methods=["PUT"])
def api_update_transaction(transaction_id: int):
    """Update an existing transaction in Oracle Database."""
    payload = request.get_json(silent=True)
    if payload is None:
        return jsonify({"success": False, "message": "Invalid or missing JSON request body."}), 400

    try:
        updated = update_transaction(transaction_id, payload)
        return (
            jsonify(
                {
                    "success": True,
                    "message": f"Transaction #{transaction_id} updated successfully.",
                    "transaction": updated,
                }
            ),
            200,
        )
    except ValidationError as exc:
        return jsonify({"success": False, "message": str(exc)}), 400
    except NotFoundError as exc:
        return jsonify({"success": False, "message": str(exc)}), 404


@expense_bp.route("/api/transactions/<int:transaction_id>", methods=["DELETE"])
def api_delete_transaction(transaction_id: int):
    """Delete an existing transaction from Oracle Database."""
    try:
        delete_transaction(transaction_id)
        return (
            jsonify(
                {
                    "success": True,
                    "message": f"Transaction #{transaction_id} deleted successfully.",
                }
            ),
            200,
        )
    except ValidationError as exc:
        return jsonify({"success": False, "message": str(exc)}), 400
    except NotFoundError as exc:
        return jsonify({"success": False, "message": str(exc)}), 404
