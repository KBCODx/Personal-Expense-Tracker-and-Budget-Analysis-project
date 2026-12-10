"""Flask application entrypoint and Oracle database health integration."""

import atexit
from pathlib import Path
import sys

from flask import Flask, jsonify, redirect, request, send_from_directory

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.config import BASE_DIR, Config
from backend.database import DatabaseConfigError, DatabaseConnectionError, DatabaseError, close_pool, test_connection
from backend.routes.auth_routes import auth_bp
from backend.routes.budget_routes import budget_bp
from backend.routes.dashboard_routes import dashboard_bp
from backend.routes.expense_routes import expense_bp
from backend.routes.report_routes import report_bp


def create_app() -> Flask:
    """Create and configure the Flask application."""
    app = Flask(
        __name__,
        template_folder=str(BASE_DIR / "templates"),
        static_folder=str(BASE_DIR / "static"),
    )
    app.config.from_object(Config)
    app.register_blueprint(auth_bp)
    app.register_blueprint(expense_bp)
    app.register_blueprint(budget_bp)
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(report_bp)

    @app.route("/")
    def index():
        return redirect("/templates/dashboard.html")

    @app.route("/templates/<path:filename>")
    def serve_template_page(filename: str):
        return send_from_directory(BASE_DIR / "templates", filename)

    @app.route("/frontend/<path:filename>")
    def serve_frontend_asset(filename: str):
        return send_from_directory(BASE_DIR / "frontend", filename)

    @app.route("/api/health/db", methods=["GET"])
    def db_health():
        status = test_connection()
        http_code = 200 if status["connected"] else 503
        return jsonify(status), http_code

    @app.errorhandler(DatabaseConfigError)
    def handle_db_config_error(exc: DatabaseConfigError):
        return jsonify({"success": False, "error": "Database configuration error", "message": str(exc)}), 503

    @app.errorhandler(DatabaseConnectionError)
    def handle_db_conn_error(exc: DatabaseConnectionError):
        return jsonify({"success": False, "error": "Oracle connection unavailable", "message": str(exc)}), 503

    @app.errorhandler(DatabaseError)
    def handle_db_error(exc: DatabaseError):
        return jsonify({"success": False, "error": "Oracle database error", "message": str(exc)}), 500

    @app.errorhandler(404)
    def handle_not_found(exc):
        if request.path.startswith("/api/"):
            return jsonify({"success": False, "message": "API endpoint not found."}), 404
        return exc

    @app.errorhandler(405)
    def handle_method_not_allowed(exc):
        if request.path.startswith("/api/"):
            return jsonify({"success": False, "message": "HTTP method not allowed for this endpoint."}), 405
        return exc

    atexit.register(close_pool)
    return app


app = create_app()

if __name__ == "__main__":
    db_status = test_connection()
    if db_status["connected"]:
        print("[Oracle DB]", db_status["message"])
    else:
        print("[Oracle DB WARNING]", db_status["message"])
    app.run(host="127.0.0.1", port=5000, debug=Config.DEBUG)
