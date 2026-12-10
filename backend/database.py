"""Oracle Database connection management and reusable query/PLSQL helpers.

Uses the official `oracledb` driver exclusively (no SQLite/MySQL fallback).
Credentials are read strictly from environment variables via `backend.config.Config`.
"""

from contextlib import contextmanager
import logging
from pathlib import Path
import sys
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple, Union

import oracledb

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.config import Config

logger = logging.getLogger(__name__)

_pool: Optional[oracledb.ConnectionPool] = None
_thick_initialized = False

PLACEHOLDER_VALUES = {"your_oracle_username", "your_oracle_password", ""}


class DatabaseError(Exception):
    """Base exception for Oracle database operations."""


class DatabaseConfigError(DatabaseError):
    """Raised when required Oracle environment variables are missing or invalid."""


class DatabaseConnectionError(DatabaseError):
    """Raised when the Oracle Database server cannot be reached or authenticated."""


class DatabaseQueryError(DatabaseError):
    """Raised when a SQL statement or PL/SQL call fails."""


def _validate_config() -> Tuple[str, str, str]:
    """Validate that required Oracle credentials exist in environment variables."""
    user = Config.ORACLE_USER
    password = Config.ORACLE_PASSWORD
    dsn = Config.ORACLE_DSN

    missing = []
    if user in PLACEHOLDER_VALUES:
        missing.append("ORACLE_USER")
    if password in PLACEHOLDER_VALUES:
        missing.append("ORACLE_PASSWORD")
    if not dsn:
        missing.append("ORACLE_DSN (or ORACLE_HOST, ORACLE_PORT, ORACLE_SERVICE_NAME)")

    if missing:
        raise DatabaseConfigError(
            "Oracle Database credentials are not configured. "
            f"Missing or placeholder environment variable(s): {', '.join(missing)}. "
            "Copy .env.example to .env and set valid Oracle credentials."
        )

    return user, password, dsn


def _maybe_init_thick_mode() -> None:
    """Enable Thick mode only if ORACLE_LIB_DIR is explicitly configured."""
    global _thick_initialized
    if Config.ORACLE_LIB_DIR and not _thick_initialized:
        try:
            oracledb.init_oracle_client(lib_dir=Config.ORACLE_LIB_DIR)
            _thick_initialized = True
            logger.info("Initialized oracledb Thick mode from %s", Config.ORACLE_LIB_DIR)
        except oracledb.Error as exc:
            raise DatabaseConnectionError(
                f"Failed to initialize Oracle Client from ORACLE_LIB_DIR='{Config.ORACLE_LIB_DIR}': {exc}"
            ) from exc


def _sanitize_error_message(msg: str) -> str:
    """Ensure database passwords are never exposed in logs or API responses."""
    text = str(msg)
    if Config.ORACLE_PASSWORD:
        text = text.replace(Config.ORACLE_PASSWORD, "***")
    return text


def init_pool() -> oracledb.ConnectionPool:
    """Create and cache the Oracle connection pool."""
    global _pool
    if _pool is not None:
        return _pool

    user, password, dsn = _validate_config()
    _maybe_init_thick_mode()

    try:
        _pool = oracledb.create_pool(
            user=user,
            password=password,
            dsn=dsn,
            min=Config.ORACLE_POOL_MIN,
            max=Config.ORACLE_POOL_MAX,
            increment=Config.ORACLE_POOL_INCREMENT,
        )
        logger.info("Oracle connection pool initialized for DSN '%s'.", dsn)
        return _pool
    except oracledb.Error as exc:
        raise DatabaseConnectionError(
            f"Unable to create Oracle connection pool for DSN '{dsn}': {_sanitize_error_message(exc)}"
        ) from exc


def close_pool() -> None:
    """Close the cached Oracle connection pool if open."""
    global _pool
    if _pool is not None:
        try:
            _pool.close(force=True)
        finally:
            _pool = None
            logger.info("Oracle connection pool closed.")


@contextmanager
def get_connection():
    """Context manager that acquires a pooled Oracle connection and releases it safely."""
    pool = init_pool()
    conn = None
    try:
        conn = pool.acquire()
        yield conn
    except oracledb.Error as exc:
        raise DatabaseConnectionError(f"Oracle connection acquisition failed: {exc}") from exc
    finally:
        if conn is not None:
            try:
                pool.release(conn)
            except oracledb.Error:
                pass


def _rows_to_dicts(cursor: oracledb.Cursor, rows: Iterable[Tuple[Any, ...]]) -> List[Dict[str, Any]]:
    """Convert cursor rows into dictionaries using lowercase column names."""
    columns = [col[0].lower() for col in cursor.description]
    return [dict(zip(columns, row)) for row in rows]


def execute_query(
    sql: str,
    params: Optional[Union[Dict[str, Any], Sequence[Any]]] = None,
    fetch_one: bool = False,
    as_dict: bool = True,
) -> Union[List[Dict[str, Any]], Dict[str, Any], List[Tuple[Any, ...]], Tuple[Any, ...], None]:
    """Execute a SELECT query against Oracle and return rows safely."""
    with get_connection() as conn:
        try:
            with conn.cursor() as cursor:
                cursor.execute(sql, params or {})
                if fetch_one:
                    row = cursor.fetchone()
                    if row is None:
                        return None
                    if as_dict:
                        columns = [col[0].lower() for col in cursor.description]
                        return dict(zip(columns, row))
                    return row

                rows = cursor.fetchall()
                return _rows_to_dicts(cursor, rows) if as_dict else rows
        except oracledb.Error as exc:
            raise DatabaseQueryError(f"Oracle query execution failed: {exc}") from exc


def execute_dml(
    sql: str,
    params: Optional[Union[Dict[str, Any], Sequence[Any]]] = None,
    commit: bool = True,
) -> int:
    """Execute INSERT, UPDATE, or DELETE with rollback on error. Returns affected row count."""
    with get_connection() as conn:
        try:
            with conn.cursor() as cursor:
                cursor.execute(sql, params or {})
                affected = cursor.rowcount
            if commit:
                conn.commit()
            return affected
        except oracledb.Error as exc:
            conn.rollback()
            raise DatabaseQueryError(f"Oracle DML execution failed: {exc}") from exc


def execute_many(
    sql: str,
    rows: Sequence[Union[Dict[str, Any], Sequence[Any]]],
    commit: bool = True,
) -> int:
    """Execute a batch INSERT/UPDATE/DELETE statement with rollback on error."""
    if not rows:
        return 0
    with get_connection() as conn:
        try:
            with conn.cursor() as cursor:
                cursor.executemany(sql, rows)
                affected = cursor.rowcount
            if commit:
                conn.commit()
            return affected
        except oracledb.Error as exc:
            conn.rollback()
            raise DatabaseQueryError(f"Oracle batch execution failed: {exc}") from exc


def call_procedure(
    proc_name: str,
    params: Optional[Sequence[Any]] = None,
    commit: bool = True,
) -> None:
    """Invoke a PL/SQL stored procedure."""
    with get_connection() as conn:
        try:
            with conn.cursor() as cursor:
                cursor.callproc(proc_name, list(params or []))
            if commit:
                conn.commit()
        except oracledb.Error as exc:
            conn.rollback()
            raise DatabaseQueryError(f"PL/SQL procedure '{proc_name}' failed: {exc}") from exc


def call_function(
    func_name: str,
    return_type: Any,
    params: Optional[Sequence[Any]] = None,
) -> Any:
    """Invoke a PL/SQL stored function and return its scalar value."""
    with get_connection() as conn:
        try:
            with conn.cursor() as cursor:
                return cursor.callfunc(func_name, return_type, list(params or []))
        except oracledb.Error as exc:
            raise DatabaseQueryError(f"PL/SQL function '{func_name}' failed: {exc}") from exc


def call_refcursor_proc(
    proc_name: str,
    in_params: Optional[Sequence[Any]] = None,
) -> List[Dict[str, Any]]:
    """Invoke a PL/SQL procedure whose final OUT parameter is a SYS_REFCURSOR."""
    with get_connection() as conn:
        try:
            with conn.cursor() as cursor:
                out_cursor = conn.cursor()
                args = list(in_params or []) + [out_cursor]
                cursor.callproc(proc_name, args)
                rows = out_cursor.fetchall()
                result = _rows_to_dicts(out_cursor, rows)
                out_cursor.close()
                return result
        except oracledb.Error as exc:
            raise DatabaseQueryError(
                f"PL/SQL SYS_REFCURSOR procedure '{proc_name}' failed: {exc}"
            ) from exc


def test_connection() -> Dict[str, Any]:
    """Test Oracle connectivity and return a structured diagnostic dictionary."""
    try:
        user, _, dsn = _validate_config()
    except DatabaseConfigError as exc:
        return {
            "connected": False,
            "error_type": "ConfigurationError",
            "message": str(exc),
            "details": {
                "driver": f"python-oracledb {oracledb.__version__}",
                "mode": "Thick" if Config.ORACLE_LIB_DIR else "Thin",
            },
        }

    try:
        row = execute_query(
            """
            SELECT
                USER AS connected_user,
                SYS_CONTEXT('USERENV', 'CURRENT_SCHEMA') AS current_schema,
                SYS_CONTEXT('USERENV', 'DB_NAME') AS db_name,
                TO_CHAR(SYSTIMESTAMP, 'YYYY-MM-DD HH24:MI:SS') AS server_time
            FROM DUAL
            """,
            fetch_one=True,
        )
        return {
            "connected": True,
            "message": f"Successfully connected to Oracle Database ({dsn}) as '{user}'.",
            "details": {
                "driver": f"python-oracledb {oracledb.__version__}",
                "mode": "Thick" if _thick_initialized else "Thin",
                "dsn": dsn,
                **(row or {}),
            },
        }
    except DatabaseError as exc:
        return {
            "connected": False,
            "error_type": type(exc).__name__,
            "message": f"Failed to connect to Oracle Database ({dsn}): {exc}",
            "details": {
                "driver": f"python-oracledb {oracledb.__version__}",
                "mode": "Thick" if Config.ORACLE_LIB_DIR else "Thin",
                "dsn": dsn,
                "user": user,
            },
        }


if __name__ == "__main__":
    result = test_connection()
    if result["connected"]:
        print("[SUCCESS]", result["message"])
        print("Details:", result["details"])
        close_pool()
        sys.exit(0)
    else:
        print(f"[ERROR - {result.get('error_type', 'DatabaseError')}]", result["message"])
        print("Details:", result["details"])
        close_pool()
        sys.exit(1)
