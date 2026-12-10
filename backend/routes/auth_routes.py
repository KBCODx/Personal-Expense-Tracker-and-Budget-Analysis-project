"""Optional authentication routes with salted password hashing."""

from flask import Blueprint, jsonify, request, session

from backend.services.auth_service import authenticate_user, register_user
from backend.services.expense_service import ValidationError

auth_bp = Blueprint("auth_bp", __name__)


@auth_bp.route("/api/auth/register", methods=["POST"])
def api_register():
    """Register a user with a securely hashed password."""
    payload = request.get_json(silent=True)
    if payload is None:
        return jsonify({"success": False, "message": "Invalid or missing JSON request body."}), 400
    try:
        user = register_user(
            username=payload.get("username", ""),
            email=payload.get("email", ""),
            password=payload.get("password", ""),
        )
        session["user_id"] = user["user_id"]
        session["username"] = user["username"]
        return jsonify({"success": True, "message": "User registered securely.", "user": user}), 201
    except ValidationError as exc:
        return jsonify({"success": False, "message": str(exc)}), 400


@auth_bp.route("/api/auth/login", methods=["POST"])
def api_login():
    """Authenticate a user using PBKDF2-HMAC-SHA256 verification."""
    payload = request.get_json(silent=True)
    if payload is None:
        return jsonify({"success": False, "message": "Invalid or missing JSON request body."}), 400
    try:
        user = authenticate_user(
            username=payload.get("username", ""),
            password=payload.get("password", ""),
        )
        session["user_id"] = user["user_id"]
        session["username"] = user["username"]
        return jsonify({"success": True, "message": "Login successful.", "user": user}), 200
    except ValidationError as exc:
        return jsonify({"success": False, "message": str(exc)}), 401


@auth_bp.route("/api/auth/logout", methods=["POST"])
def api_logout():
    """Clear active user session."""
    session.clear()
    return jsonify({"success": True, "message": "Logged out."}), 200


@auth_bp.route("/api/auth/me", methods=["GET"])
def api_me():
    """Return current session status without exposing sensitive fields."""
    if "user_id" not in session:
        return jsonify({"success": True, "authenticated": False, "user": None}), 200
    return (
        jsonify(
            {
                "success": True,
                "authenticated": True,
                "user": {
                    "user_id": session["user_id"],
                    "username": session.get("username"),
                },
            }
        ),
        200,
    )
