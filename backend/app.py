"""Flask application entrypoint and Oracle database health integration."""

import atexit
from pathlib import Path
import sys

from flask import Flask, jsonify, redirect, send_from_directory

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.config import BASE_DIR, Config
from backend.database import DatabaseConfigError, DatabaseError, close_pool, test_connection


def create_app() -> Flask:
    """Create and configure the Flask application."""
    app = Flask(
        __name__,
        template_folder=str(BASE_DIR / "templates"),
        static_folder=str(BASE_DIR / "static"),
    )
    app.config.from_object(Config)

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
        return jsonify({"error": "Database configuration error", "message": str(exc)}), 500

    @app.errorhandler(DatabaseError)
    def handle_db_error(exc: DatabaseError):
        return jsonify({"error": "Oracle database error", "message": str(exc)}), 503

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
