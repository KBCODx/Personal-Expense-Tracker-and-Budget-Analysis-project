"""Flask routes for Budget Management and PL/SQL alert evaluation."""

from flask import Blueprint, jsonify, request

from backend.services.budget_service import (
    check_budget,
    get_budget_overview,
    get_remaining_budget_fn,
    set_category_budget,
    set_overall_budget,
)
from backend.services.expense_service import NotFoundError, ValidationError, resolve_user_id

budget_bp = Blueprint("budget_bp", __name__)


@budget_bp.route("/api/budgets/overview", methods=["GET"])
def api_budget_overview():
    """Return monthly budget comparison, category statuses, and CHECK_BUDGET alerts."""
    try:
        month = request.args.get("month")
        user_id = request.args.get("user_id")
        overview = get_budget_overview(budget_month=month, user_id=user_id)
        return jsonify({"success": True, **overview}), 200
    except ValidationError as exc:
        return jsonify({"success": False, "message": str(exc)}), 400
    except NotFoundError as exc:
        return jsonify({"success": False, "message": str(exc)}), 404


@budget_bp.route("/api/budgets/overall", methods=["POST", "PUT"])
def api_set_overall_budget():
    """Create or update the user's overall monthly budget cap via PL/SQL."""
    payload = request.get_json(silent=True)
    if payload is None:
        return jsonify({"success": False, "message": "Invalid or missing JSON request body."}), 400

    try:
        saved = set_overall_budget(
            monthly_budget=payload.get("monthly_budget"),
            budget_month=payload.get("budget_month"),
            user_id=payload.get("user_id"),
        )
        return (
            jsonify(
                {
                    "success": True,
                    "message": f"Monthly budget cap for {saved['budget_month']} updated.",
                    **saved,
                }
            ),
            200,
        )
    except ValidationError as exc:
        return jsonify({"success": False, "message": str(exc)}), 400
    except NotFoundError as exc:
        return jsonify({"success": False, "message": str(exc)}), 404


@budget_bp.route("/api/budgets/category", methods=["POST", "PUT"])
def api_set_category_budget():
    """Create or update a category-wise monthly limit via PL/SQL and evaluate CHECK_BUDGET."""
    payload = request.get_json(silent=True)
    if payload is None:
        return jsonify({"success": False, "message": "Invalid or missing JSON request body."}), 400

    try:
        result = set_category_budget(
            category_id=payload.get("category_id"),
            monthly_limit=payload.get("monthly_limit"),
            budget_month=payload.get("budget_month"),
            user_id=payload.get("user_id"),
        )
        return (
            jsonify(
                {
                    "success": True,
                    "message": f"Budget for {result['category_name']} ({result['budget_month']}) updated.",
                    "budget": result,
                }
            ),
            200,
        )
    except ValidationError as exc:
        return jsonify({"success": False, "message": str(exc)}), 400
    except NotFoundError as exc:
        return jsonify({"success": False, "message": str(exc)}), 404


@budget_bp.route("/api/budgets/check", methods=["GET"])
def api_check_budget():
    """Directly invoke Oracle PL/SQL CHECK_BUDGET and GET_REMAINING_BUDGET."""
    raw_cat_id = request.args.get("category_id")
    if not raw_cat_id:
        return jsonify({"success": False, "message": "category_id query parameter is required."}), 400

    try:
        category_id = int(raw_cat_id)
        raw_user_id = request.args.get("user_id")
        uid = resolve_user_id(int(raw_user_id) if raw_user_id else None)
        month = request.args.get("month")

        status = check_budget(uid, category_id, month)
        fn_remaining = get_remaining_budget_fn(uid, category_id, month)
        status["function_remaining_budget"] = fn_remaining
        return jsonify({"success": True, "result": status}), 200
    except ValueError:
        return jsonify({"success": False, "message": "category_id and user_id must be integers."}), 400
    except ValidationError as exc:
        return jsonify({"success": False, "message": str(exc)}), 400
    except NotFoundError as exc:
        return jsonify({"success": False, "message": str(exc)}), 404
