"""Flask routes for Reports & Expense Analysis."""

from flask import Blueprint, Response, jsonify, request

from backend.services.expense_service import NotFoundError, ValidationError
from backend.services.report_service import export_report_csv, get_reports_analysis

report_bp = Blueprint("report_bp", __name__)


@report_bp.route("/api/reports/analysis", methods=["GET"])
def api_reports_analysis():
    """Return all expense reports, pandas summaries, and Chart.js datasets."""
    try:
        start_date = request.args.get("start_date")
        end_date = request.args.get("end_date")
        user_id = request.args.get("user_id")
        data = get_reports_analysis(
            start_date=start_date,
            end_date=end_date,
            user_id=int(user_id) if user_id else None,
        )
        return jsonify({"success": True, **data}), 200
    except ValueError:
        return jsonify({"success": False, "message": "user_id must be an integer."}), 400
    except ValidationError as exc:
        return jsonify({"success": False, "message": str(exc)}), 400
    except NotFoundError as exc:
        return jsonify({"success": False, "message": str(exc)}), 404


@report_bp.route("/api/reports/export", methods=["GET"])
def api_export_report_csv():
    """Export the selected report as a downloadable CSV generated via pandas."""
    try:
        report_type = request.args.get("type", "category")
        start_date = request.args.get("start_date")
        end_date = request.args.get("end_date")
        user_id = request.args.get("user_id")

        filename, csv_content = export_report_csv(
            report_type=report_type,
            start_date=start_date,
            end_date=end_date,
            user_id=int(user_id) if user_id else None,
        )
        return Response(
            csv_content,
            status=200,
            mimetype="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    except ValueError:
        return jsonify({"success": False, "message": "user_id must be an integer."}), 400
    except ValidationError as exc:
        return jsonify({"success": False, "message": str(exc)}), 400
    except NotFoundError as exc:
        return jsonify({"success": False, "message": str(exc)}), 404
