"""Keyword-based automatic expense categorization module.

Uses transparent, deterministic Python keyword rules (no machine learning)
and maps matched rule groups onto existing Oracle CATEGORIES records.
"""

import re
from typing import Any, Dict, List, Optional, Sequence


# Ordered keyword rules: (logical_group, oracle_category_aliases, keywords)
CATEGORY_KEYWORD_RULES: List[Dict[str, Any]] = [
    {
        "group": "Food",
        "aliases": ["Food", "Food & Dining"],
        "keywords": [
            "restaurant",
            "swiggy",
            "zomato",
            "food",
            "dining",
            "cafe",
            "coffee",
            "grocery",
            "groceries",
            "supermarket",
            "whole foods",
            "trader joe",
            "pizza",
            "burger",
            "lunch",
            "dinner",
            "breakfast",
            "bakery",
            "bistro",
        ],
    },
    {
        "group": "Travel",
        "aliases": ["Travel", "Transportation"],
        "keywords": [
            "uber",
            "ola",
            "metro",
            "cab",
            "taxi",
            "fuel",
            "petrol",
            "diesel",
            "flight",
            "train",
            "bus",
            "parking",
            "toll",
            "transit",
            "airline",
            "airport",
            "rideshare",
        ],
    },
    {
        "group": "Shopping",
        "aliases": ["Shopping"],
        "keywords": [
            "amazon",
            "flipkart",
            "myntra",
            "mall",
            "store",
            "apparel",
            "clothes",
            "shoes",
            "electronics",
            "shopping",
            "jacket",
            "boots",
        ],
    },
    {
        "group": "Bills",
        "aliases": ["Bills", "Utilities"],
        "keywords": [
            "electricity",
            "electric",
            "water",
            "gas",
            "bill",
            "internet",
            "wifi",
            "fiber",
            "mobile",
            "recharge",
            "broadband",
            "utility",
            "utilities",
            "power",
        ],
    },
    {
        "group": "Healthcare",
        "aliases": ["Healthcare"],
        "keywords": [
            "hospital",
            "medicine",
            "pharmacy",
            "doctor",
            "clinic",
            "dental",
            "medical",
            "health",
            "checkup",
            "lab",
        ],
    },
    {
        "group": "Housing",
        "aliases": ["Housing", "Housing & Rent"],
        "keywords": [
            "rent",
            "lease",
            "apartment",
            "mortgage",
            "housing",
        ],
    },
    {
        "group": "Entertainment",
        "aliases": ["Entertainment"],
        "keywords": [
            "netflix",
            "spotify",
            "movie",
            "cinema",
            "concert",
            "streaming",
            "game",
            "tickets",
            "theater",
        ],
    },
]


def _match_keyword(text: str, keyword: str) -> bool:
    """Case-insensitive word-boundary match for a keyword or phrase."""
    pattern = rf"\b{re.escape(keyword.lower())}\b"
    return re.search(pattern, text) is not None


def _find_matching_oracle_category(
    aliases: Sequence[str],
    available_categories: Optional[List[Dict[str, Any]]],
) -> Optional[Dict[str, Any]]:
    """Resolve the best matching Expense category from Oracle CATEGORIES."""
    if not available_categories:
        return None

    expense_cats = [
        c for c in available_categories if c.get("category_type", "Expense") == "Expense"
    ]
    for alias in aliases:
        for cat in expense_cats:
            if str(cat.get("category_name", "")).strip().lower() == alias.lower():
                return cat
    return None


def categorize_expense(
    description: str,
    available_categories: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """Automatically suggest an expense category from a description using keyword rules.

    Handles unknown descriptions gracefully by returning matched=False and category_id=None
    so the caller or user can choose a category manually.
    """
    cleaned = str(description or "").strip()
    if not cleaned:
        return {
            "matched": False,
            "suggested_group": "Unknown",
            "category_id": None,
            "category_name": None,
            "matched_keyword": None,
            "message": "Enter a description to get a category suggestion, or select one manually.",
        }

    text_lower = cleaned.lower()

    for rule in CATEGORY_KEYWORD_RULES:
        for kw in rule["keywords"]:
            if _match_keyword(text_lower, kw):
                oracle_cat = _find_matching_oracle_category(
                    rule["aliases"], available_categories
                )
                return {
                    "matched": True,
                    "suggested_group": rule["group"],
                    "category_id": int(oracle_cat["category_id"]) if oracle_cat else None,
                    "category_name": oracle_cat["category_name"] if oracle_cat else rule["aliases"][0],
                    "matched_keyword": kw,
                    "message": (
                        f"Suggested '{oracle_cat['category_name'] if oracle_cat else rule['aliases'][0]}' "
                        f"based on keyword '{kw}'."
                    ),
                }

    # Handle unknown descriptions cleanly
    fallback_cat = _find_matching_oracle_category(
        ["Other", "Miscellaneous", "Uncategorized"], available_categories
    )
    if fallback_cat:
        return {
            "matched": False,
            "suggested_group": "Unknown",
            "category_id": int(fallback_cat["category_id"]),
            "category_name": fallback_cat["category_name"],
            "matched_keyword": None,
            "message": (
                f"No keyword matched; defaulted to '{fallback_cat['category_name']}'. "
                "You can select any category manually."
            ),
        }

    return {
        "matched": False,
        "suggested_group": "Unknown",
        "category_id": None,
        "category_name": None,
        "matched_keyword": None,
        "message": "Unknown description. Please select a category manually.",
    }
