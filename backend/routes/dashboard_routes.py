"""Flask routes for Dashboard analytics powered by Oracle Database."""

from flask import Blueprint, jsonify, request

from backend.services.dashboard_service import get_dashboard_data
from backend.services.expense_service import NotFoundError, ValidationError

dashboard_bp = Blueprint("dashboard_bp", __name__)


@dashboard_bp.route("/api/dashboard", methods=["GET"])
def api_dashboard():
    """Return real-time KPIs, trends, category spending, alerts, and recent transactions."""
    try:
        month = request.args.get("month")
        user_id = request.args.get("user_id")
        data = get_dashboard_data(month=month, user_id=user_id)
        return jsonify({"success": True, **data}), 200
    except ValidationError as exc:
        return jsonify({"success": False, "message": str(exc)}), 400
    except NotFoundError as exc:
        return jsonify({"success": False, "message": str(exc)}), 404
