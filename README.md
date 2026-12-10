# Personal Expense Tracker and Budget Analysis System

**FinTrack** is a full-stack personal finance management and budget analytics web application built with **HTML, CSS, JavaScript, Chart.js, Python Flask, Oracle Database, PL/SQL, and pandas**.

---

## Table of Contents

1. [Project Title](#1-project-title)
2. [Introduction](#2-introduction)
3. [Problem Statement](#3-problem-statement)
4. [Objectives](#4-objectives)
5. [Technologies Used](#5-technologies-used)
6. [System Architecture](#6-system-architecture)
7. [Database Design](#7-database-design)
8. [ER Diagram](#8-er-diagram)
9. [Database Tables](#9-database-tables)
10. [SQL Queries Used](#10-sql-queries-used)
11. [PL/SQL Procedure Explanation](#11-plsql-procedure-explanation)
12. [Python Functionality](#12-python-functionality)
13. [Application Features](#13-application-features)
14. [Screenshots](#14-screenshots)
15. [Installation Instructions](#15-installation-instructions)
16. [How to Run the Application](#16-how-to-run-the-application)
17. [Testing Results](#17-testing-results)
18. [Future Scope](#18-future-scope)
19. [Conclusion](#19-conclusion)

---

## 1. Project Title

**Personal Expense Tracker and Budget Analysis System (FinTrack)**  
*A Full-Stack Web Application Using Python Flask, Oracle Database, PL/SQL, pandas, and Chart.js*

---

## 2. Introduction

Managing personal finances effectively requires clear visibility into daily cash inflows, category-wise expenses, monthly savings, and budget limits. Spreadsheets and manual expense logs often become error-prone, lack real-time threshold alerts, and fail to provide instant visual insights.

The **Personal Expense Tracker and Budget Analysis System** addresses this need through a clean, responsive web interface connected to a **Python Flask** backend and an **Oracle Database** persistence layer. Business-critical budget checks and remaining-balance calculations are enforced directly inside Oracle using **PL/SQL stored procedures and functions**, while analytical summaries and CSV exports leverage **Oracle SQL aggregations** and **Python `pandas`**.

---

## 3. Problem Statement

Individuals frequently overspend across discretionary categories such as dining, shopping, and travel because:

- Expense records are scattered across bank apps, receipts, and notes without unified categorization.
- Traditional tracking tools do not proactively warn users when monthly or category spending approaches critical thresholds (such as 80% or 100% of a budget).
- Generating monthly, yearly, and category-wise financial reports requires tedious manual aggregation.
- Storing financial data without proper constraints, parameterized queries, and credential protection introduces data integrity and security risks.

---

## 4. Objectives

- Build a responsive, modern multi-page finance web application (`Dashboard`, `Add Expense`, `View Transactions`, `Manage Budget`, `Reports`).
- Design a normalized relational schema in **Oracle Database** with primary keys, foreign keys, `NOT NULL`, `UNIQUE`, `CHECK` constraints, sequences, and indexes.
- Implement **PL/SQL stored procedures (`CHECK_BUDGET`, `SET_CATEGORY_BUDGET`, `SET_OVERALL_BUDGET`)** and a **PL/SQL function (`GET_REMAINING_BUDGET`)** to automate budget comparisons and threshold alerts (80% warning and >100% exceeded alerts).
- Connect Python Flask securely to Oracle Database using the official `oracledb` driver and environment-based credentials (`.env`).
- Provide keyword-based automatic expense categorization with manual override support.
- Deliver interactive **Chart.js** visualizations and **pandas**-powered analytical reports with CSV export.

---

## 5. Technologies Used

| Layer | Technology | Purpose |
|---|---|---|
| **Frontend** | HTML5, CSS3, Vanilla JavaScript (ES6) | Responsive multi-page UI, inline validation, modal confirmations, cross-tab sync |
| **Data Visualization** | Chart.js (`v4.4.4`) | Bar, Doughnut, and Line charts for dashboard and analytical reports |
| **Backend Framework** | Python 3, Flask (`>=3.0.0`) | Modular Blueprint REST APIs, static/template serving, JSON error handling |
| **Database Driver** | `oracledb` (`>=2.0.0`) | Pooled Oracle connections, bind-parameterized SQL, PL/SQL `callproc`/`callfunc` |
| **Data Processing** | `pandas` (`>=2.0.0`) | Savings calculations, averages, category share metrics, and CSV report export |
| **Database** | Oracle Database (Oracle SQL & PL/SQL) | Relational storage, sequences, constraints, stored procedures & functions |
| **Configuration & Security** | `python-dotenv`, `werkzeug.security` | `.env` credential management and salted PBKDF2-HMAC-SHA256 password hashing |

---

## 6. System Architecture

The application follows a **three-tier modular architecture**:

```mermaid
flowchart LR
    subgraph Client["Presentation Tier (Browser)"]
        UI["HTML5 / CSS3 / JS Pages"]
        Charts["Chart.js Visualizations"]
        APIJS["frontend/js/api.js (Fetch API)"]
    end

    subgraph Server["Application Tier (Python Flask)"]
        App["backend/app.py (Flask Factory)"]
        Routes["Blueprints: expense, budget, dashboard, report, auth"]
        Services["Services: categorizer, pandas analytics, PBKDF2 auth"]
        DBLayer["backend/database.py (oracledb Pool)"]
    end

    subgraph Oracle["Data Tier (Oracle Database)"]
        Tables["Tables: USERS, CATEGORIES, TRANSACTIONS, BUDGETS, OVERALL_BUDGETS"]
        PLSQL["PL/SQL: CHECK_BUDGET, GET_REMAINING_BUDGET, SET_*_BUDGET"]
    end

    UI --> APIJS
    Charts --> UI
    APIJS -->|"JSON / HTTP"| App
    App --> Routes --> Services --> DBLayer
    DBLayer -->|"Bind-Parameterized SQL"| Tables
    DBLayer -->|"callproc / callfunc"| PLSQL
    PLSQL --> Tables
```

---

## 7. Database Design

The Oracle Database schema is normalized to **Third Normal Form (3NF)**:

1. **Entity Separation**: Users, Categories, Transactions, Category Budgets, and Overall Monthly Budgets are stored in separate tables linked via foreign keys.
2. **Referential Integrity**: Every transaction and budget references an existing `user_id` (`ON DELETE CASCADE`) and `category_id`.
3. **Domain & Business Constraints**:
   - `amount > 0` and `monthly_limit > 0` enforced at both the Flask validation layer and Oracle `CHECK` constraints.
   - `transaction_type` and `category_type` restricted to `('Income', 'Expense')`.
   - `budget_month` validated with `REGEXP_LIKE(budget_month, '^\d{4}-(0[1-9]|1[0-2])$')` (`YYYY-MM`).
   - Composite uniqueness enforced on `(category_name, category_type)`, `(user_id, category_id, budget_month)`, and `(user_id, budget_month)`.
4. **Performance Indexing**: Composite B-tree indexes on `transactions(user_id, transaction_date)`, `transactions(category_id)`, `transactions(transaction_type)`, and `budgets(user_id, budget_month)`.

---

## 8. ER Diagram

```mermaid
erDiagram
    USERS ||--o{ TRANSACTIONS : records
    USERS ||--o{ BUDGETS : configures
    USERS ||--o{ OVERALL_BUDGETS : sets
    CATEGORIES ||--o{ TRANSACTIONS : classifies
    CATEGORIES ||--o{ BUDGETS : limits

    USERS {
        NUMBER user_id PK
        VARCHAR2 username UK
        VARCHAR2 email UK
        VARCHAR2 password
        TIMESTAMP created_at
    }

    CATEGORIES {
        NUMBER category_id PK
        VARCHAR2 category_name
        VARCHAR2 category_type
    }

    TRANSACTIONS {
        NUMBER transaction_id PK
        NUMBER user_id FK
        NUMBER category_id FK
        NUMBER amount
        VARCHAR2 transaction_type
        VARCHAR2 description
        DATE transaction_date
        TIMESTAMP created_at
    }

    BUDGETS {
        NUMBER budget_id PK
        NUMBER user_id FK
        NUMBER category_id FK
        NUMBER monthly_limit
        VARCHAR2 budget_month
        TIMESTAMP created_at
    }

    OVERALL_BUDGETS {
        NUMBER overall_budget_id PK
        NUMBER user_id FK
        NUMBER monthly_budget
        VARCHAR2 budget_month
        TIMESTAMP updated_at
    }
```

---

## 9. Database Tables

Defined in `database/schema.sql`:

### 9.1 `USERS`
| Column | Oracle Type | Constraints |
|---|---|---|
| `user_id` | `NUMBER(10)` | `PRIMARY KEY` (via `seq_users_id`) |
| `username` | `VARCHAR2(50)` | `NOT NULL`, `UNIQUE` |
| `email` | `VARCHAR2(120)` | `NOT NULL`, `UNIQUE`, `CHECK (REGEXP_LIKE(email, '^[^@]+@[^@]+\.[^@]+$'))` |
| `password` | `VARCHAR2(255)` | `NOT NULL` (stores salted PBKDF2-HMAC-SHA256 hash) |
| `created_at` | `TIMESTAMP` | `DEFAULT SYSTIMESTAMP`, `NOT NULL` |

### 9.2 `CATEGORIES`
| Column | Oracle Type | Constraints |
|---|---|---|
| `category_id` | `NUMBER(10)` | `PRIMARY KEY` (via `seq_categories_id`) |
| `category_name` | `VARCHAR2(100)` | `NOT NULL`, `UNIQUE(category_name, category_type)` |
| `category_type` | `VARCHAR2(20)` | `NOT NULL`, `CHECK (category_type IN ('Income', 'Expense'))` |

### 9.3 `TRANSACTIONS`
| Column | Oracle Type | Constraints |
|---|---|---|
| `transaction_id` | `NUMBER(10)` | `PRIMARY KEY` (via `seq_transactions_id`) |
| `user_id` | `NUMBER(10)` | `NOT NULL`, `FOREIGN KEY -> USERS(user_id) ON DELETE CASCADE` |
| `category_id` | `NUMBER(10)` | `NOT NULL`, `FOREIGN KEY -> CATEGORIES(category_id)` |
| `amount` | `NUMBER(12, 2)` | `NOT NULL`, `CHECK (amount > 0)` |
| `transaction_type` | `VARCHAR2(20)` | `NOT NULL`, `CHECK (transaction_type IN ('Income', 'Expense'))` |
| `description` | `VARCHAR2(255)` | `NOT NULL` |
| `transaction_date` | `DATE` | `DEFAULT SYSDATE`, `NOT NULL` |
| `created_at` | `TIMESTAMP` | `DEFAULT SYSTIMESTAMP`, `NOT NULL` |

### 9.4 `BUDGETS`
| Column | Oracle Type | Constraints |
|---|---|---|
| `budget_id` | `NUMBER(10)` | `PRIMARY KEY` (via `seq_budgets_id`) |
| `user_id` | `NUMBER(10)` | `NOT NULL`, `FOREIGN KEY -> USERS(user_id) ON DELETE CASCADE` |
| `category_id` | `NUMBER(10)` | `NOT NULL`, `FOREIGN KEY -> CATEGORIES(category_id)` |
| `monthly_limit` | `NUMBER(12, 2)` | `NOT NULL`, `CHECK (monthly_limit > 0)` |
| `budget_month` | `VARCHAR2(7)` | `NOT NULL`, `CHECK (YYYY-MM)`, `UNIQUE(user_id, category_id, budget_month)` |
| `created_at` | `TIMESTAMP` | `DEFAULT SYSTIMESTAMP`, `NOT NULL` |

### 9.5 `OVERALL_BUDGETS`
| Column | Oracle Type | Constraints |
|---|---|---|
| `overall_budget_id` | `NUMBER(10)` | `PRIMARY KEY` (via `seq_overall_budgets_id`) |
| `user_id` | `NUMBER(10)` | `NOT NULL`, `FOREIGN KEY -> USERS(user_id) ON DELETE CASCADE` |
| `monthly_budget` | `NUMBER(12, 2)` | `NOT NULL`, `CHECK (monthly_budget > 0)` |
| `budget_month` | `VARCHAR2(7)` | `NOT NULL`, `CHECK (YYYY-MM)`, `UNIQUE(user_id, budget_month)` |
| `updated_at` | `TIMESTAMP` | `DEFAULT SYSTIMESTAMP`, `NOT NULL` |

**Sequences**: `seq_users_id`, `seq_categories_id`, `seq_transactions_id`, `seq_budgets_id`, `seq_overall_budgets_id`.

---

## 10. SQL Queries Used

All backend SQL queries use Oracle bind parameters (`:param`) to prevent SQL injection. Core analytical queries (also provided in `database/sample_data.sql`) include:

1. **Total Income**:
   ```sql
   SELECT u.username, NVL(SUM(t.amount), 0) AS total_income
   FROM users u
   LEFT JOIN transactions t ON u.user_id = t.user_id AND t.transaction_type = 'Income'
   WHERE u.user_id = :user_id
   GROUP BY u.username;
   ```
2. **Total Expenses**:
   ```sql
   SELECT u.username, NVL(SUM(t.amount), 0) AS total_expenses
   FROM users u
   LEFT JOIN transactions t ON u.user_id = t.user_id AND t.transaction_type = 'Expense'
   WHERE u.user_id = :user_id
   GROUP BY u.username;
   ```
3. **Remaining Balance**:
   ```sql
   SELECT
       NVL(SUM(CASE WHEN transaction_type = 'Income'  THEN amount ELSE 0 END), 0) AS total_income,
       NVL(SUM(CASE WHEN transaction_type = 'Expense' THEN amount ELSE 0 END), 0) AS total_expenses,
       NVL(SUM(CASE WHEN transaction_type = 'Income'  THEN amount ELSE -amount END), 0) AS remaining_balance
   FROM transactions
   WHERE user_id = :user_id;
   ```
4. **Monthly Spending Summary**:
   ```sql
   SELECT
       TO_CHAR(transaction_date, 'YYYY-MM') AS month_key,
       TO_CHAR(transaction_date, 'Mon YYYY') AS month_label,
       NVL(SUM(CASE WHEN transaction_type = 'Income'  THEN amount ELSE 0 END), 0) AS income,
       NVL(SUM(CASE WHEN transaction_type = 'Expense' THEN amount ELSE 0 END), 0) AS expenses,
       COUNT(*) AS transaction_count
   FROM transactions
   WHERE user_id = :user_id
   GROUP BY TO_CHAR(transaction_date, 'YYYY-MM'), TO_CHAR(transaction_date, 'Mon YYYY')
   ORDER BY month_key ASC;
   ```
5. **Category-Wise Spending & Budget Comparison**:
   ```sql
   SELECT
       c.category_id,
       c.category_name,
       NVL(tx_agg.total_spent, 0) AS total_spent,
       NVL(tx_agg.tx_count, 0) AS tx_count,
       NVL(b_agg.budgeted_amount, 0) AS budgeted_amount
   FROM categories c
   LEFT JOIN (
       SELECT category_id, SUM(amount) AS total_spent, COUNT(*) AS tx_count
       FROM transactions
       WHERE user_id = :user_id AND transaction_type = 'Expense'
       GROUP BY category_id
   ) tx_agg ON c.category_id = tx_agg.category_id
   LEFT JOIN (
       SELECT category_id, SUM(monthly_limit) AS budgeted_amount
       FROM budgets
       WHERE user_id = :user_id
       GROUP BY category_id
   ) b_agg ON c.category_id = b_agg.category_id
   WHERE c.category_type = 'Expense'
   ORDER BY total_spent DESC, c.category_name ASC;
   ```

---

## 11. PL/SQL Procedure Explanation

Defined in `database/procedures.sql` (and `database/plsql/02_budget_pkg.sql`):

### 11.1 Function: `GET_REMAINING_BUDGET`
- **Parameters**: `p_user_id IN NUMBER`, `p_category_id IN NUMBER`, `p_budget_month IN VARCHAR2 DEFAULT TO_CHAR(SYSDATE, 'YYYY-MM')`
- **Behavior**: Queries `BUDGETS.monthly_limit` and `SUM(TRANSACTIONS.amount)` for `'Expense'` transactions in the target month, then returns `ROUND(v_limit - v_spent, 2)`. A negative return value indicates overspending.

### 11.2 Procedure: `CHECK_BUDGET`
- **Inputs**: `p_user_id IN NUMBER`, `p_category_id IN NUMBER`, `p_budget_month IN VARCHAR2 DEFAULT TO_CHAR(SYSDATE, 'YYYY-MM')`
- **Outputs**: `p_total_spent OUT NUMBER`, `p_monthly_limit OUT NUMBER`, `p_remaining_budget OUT NUMBER`, `p_utilization_pct OUT NUMBER`, `p_alert_level OUT VARCHAR2`, `p_alert_message OUT VARCHAR2`
- **Execution Flow**:
  1. Validates the category in `CATEGORIES` (raises `ORA-20001` if missing).
  2. Calculates `p_total_spent` for the specified user, category, and month.
  3. Fetches `p_monthly_limit` from `BUDGETS`; if `NO_DATA_FOUND`, sets `p_alert_level := 'NO_BUDGET'` and returns cleanly.
  4. Calls `GET_REMAINING_BUDGET` to compute `p_remaining_budget`.
  5. Computes `p_utilization_pct = ROUND((p_total_spent / p_monthly_limit) * 100, 2)` and sets alert thresholds:
     - `> 100%` → `p_alert_level := 'EXCEEDED'`
     - `>= 80%` → `p_alert_level := 'WARNING'`
     - `< 80%` → `p_alert_level := 'OK'`

### 11.3 Upsert Procedures: `SET_CATEGORY_BUDGET` & `SET_OVERALL_BUDGET`
- Validate `> 0` limits and `YYYY-MM` format (`RAISE_APPLICATION_ERROR` `-20002` to `-20007`), ensure only `'Expense'` categories receive budgets, and perform atomic `MERGE INTO` upserts using Oracle sequences.

---

## 12. Python Functionality

| Module | Responsibilities |
|---|---|
| `backend/config.py` | Loads `.env` via `python-dotenv`; manages `ORACLE_USER`, `ORACLE_PASSWORD`, `ORACLE_DSN`, pool sizes, and secure session cookie flags (`SESSION_COOKIE_HTTPONLY`, `SESSION_COOKIE_SAMESITE`). |
| `backend/database.py` | Manages `oracledb` connection pool (`init_pool`, `close_pool`, `get_connection`), reusable helpers (`execute_query`, `execute_dml`, `execute_many`, `call_procedure`, `call_function`, `call_refcursor_proc`), `test_connection()`, and credential redaction (`_sanitize_error_message`). |
| `backend/services/categorizer.py` | `categorize_expense()` performs deterministic keyword matching (`Food`, `Travel`, `Shopping`, `Bills`, `Healthcare`, `Housing`, `Entertainment`) with word boundaries and returns `matched=False` for unknown descriptions. |
| `backend/services/expense_service.py` | Validates descriptions, dates, `> 0` amounts, and category types; executes parameterized CRUD (`create_transaction`, `update_transaction`, `delete_transaction`, `list_transactions`). |
| `backend/services/budget_service.py` | Invokes Oracle PL/SQL `CHECK_BUDGET`, `GET_REMAINING_BUDGET`, `SET_CATEGORY_BUDGET`, and `SET_OVERALL_BUDGET`; aggregates dashboard alert summaries. |
| `backend/services/dashboard_service.py` | Aggregates KPIs, cumulative savings, available months, monthly trends, and recent transactions from Oracle. |
| `backend/services/report_service.py` | Combines Oracle SQL aggregations with `pandas.DataFrame` processing (savings rates, average monthly spend, highest spending category, budget variance) and `to_csv()` export. |
| `backend/services/auth_service.py` | Provides salted PBKDF2-HMAC-SHA256 password hashing (`hash_password`, `verify_password`) and user registration/authentication against `USERS`. |
| `backend/routes/*.py` & `backend/app.py` | Registers `auth_bp`, `expense_bp`, `budget_bp`, `dashboard_bp`, `report_bp`; serves HTML/JS/CSS; provides `/api/health/db` and JSON `400/404/405/500/503` error handlers. |

---

## 13. Application Features

- **Financial Dashboard (`templates/dashboard.html`)**:
  - 5 KPI cards: Total Income, Total Expenses, Remaining Balance, Monthly Budget, Total Savings.
  - Real-time PL/SQL budget warning banner when spending reaches 80% or exceeds 100%.
  - Budget utilization progress bar and top category utilization breakdown.
  - 3 Chart.js visualizations: Monthly Income vs Expense Bar Chart, Category-Wise Doughnut Chart, Monthly Spending Line Chart.
  - Month filter dropdown and auto-refresh across tabs/pages when transactions or budgets change.
- **Add Expense / Income (`templates/add-expense.html`)**:
  - Expense/Income toggle, keyword-based auto-categorization while typing, manual category override toggle, field-level validation, and live month summary.
- **View Transactions (`templates/transactions.html`)**:
  - Live search and filters by exact Date, Month, Category, Transaction Type, and Sort order.
  - Edit modal and Delete confirmation modal, plus filtered CSV export.
- **Manage Budget (`templates/manage-budget.html`)**:
  - Configure overall monthly spending cap and per-category limits with live `CHECK_BUDGET` status badges.
- **Reports & Expense Analysis (`templates/reports.html`)**:
  - Date range filters (`start_date` / `end_date` + quick presets), 6 analytical KPI cards (including Average Monthly Expenses and Highest Spending Category), 4 Chart.js charts, Monthly/Yearly/Category variance tables, `pandas` CSV export, and Print/PDF support.

---

## 14. Screenshots

Capture screenshots of the running application and place them in `docs/screenshots/` (or `static/images/`) for final report submission:

| Screen | File Path / Route | Description |
|---|---|---|
| **1. Financial Dashboard** | `/templates/dashboard.html` | Shows the 5 KPI cards, >80% budget warning banner, utilization bars, 3 Chart.js charts, and recent transactions table. |
| **2. Add Expense & Auto-Categorize** | `/templates/add-expense.html` | Demonstrates automatic keyword suggestion (e.g., `Swiggy` → `Food & Dining`), manual override option, and validation. |
| **3. Transactions Ledger** | `/templates/transactions.html` | Shows multi-criteria filtering (Search, Date, Month, Category, Type), Edit modal, and Delete confirmation dialog. |
| **4. Manage Monthly Budget** | `/templates/manage-budget.html` | Displays overall monthly cap editor, category cards, and PL/SQL `WARNING` / `EXCEEDED` alerts. |
| **5. Reports & Analysis** | `/templates/reports.html` | Displays date-range filtered Monthly, Yearly, Category, and Budget Utilization reports with 4 charts and CSV export. |

*(Placeholder markdown links once screenshots are saved:)*
- `![Dashboard Overview](docs/screenshots/01_dashboard.png)`
- `![Add Expense Auto-Categorize](docs/screenshots/02_add_expense.png)`
- `![Transactions Ledger](docs/screenshots/03_transactions.png)`
- `![Manage Budget](docs/screenshots/04_manage_budget.png)`
- `![Reports & Analysis](docs/screenshots/05_reports.png)`

---

## 15. Installation Instructions

### Prerequisites
- **Python 3.10+** (tested on Python 3.14.7)
- **Oracle Database** (e.g., Oracle Database XE / Oracle Database Free / Oracle 19c+)
- **Oracle SQL Developer** (or SQL*Plus) to execute SQL and PL/SQL scripts

### Steps
1. **Clone or open the project directory**:
   ```powershell
   cd Personal-Expense-Tracker-and-Budget-Analysis-project
   ```
2. **Create and activate a virtual environment** *(recommended)*:
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```
3. **Install Python dependencies**:
   ```powershell
   pip install -r requirements.txt
   ```
4. **Configure environment variables**:
   ```powershell
   Copy-Item .env.example .env
   ```
   Edit `.env` and fill in your actual Oracle credentials:
   ```env
   SECRET_KEY=<your-strong-random-secret-key>
   ORACLE_USER=<your_oracle_username>
   ORACLE_PASSWORD=<your_oracle_password>
   ORACLE_DSN=localhost:1521/XEPDB1
   ```

---

## 16. How to Run the Application

### Step 1: Initialize Oracle Database (SQL Developer)
Open **Oracle SQL Developer**, connect to your target Oracle schema, and execute the scripts in order using **`F5` (Run Script)**:
1. `database/schema.sql` — Creates all 5 tables, constraints, sequences, and indexes.
2. `database/sample_data.sql` — Inserts sample users, categories, multi-month transactions, and December 2026 budgets.
3. `database/procedures.sql` — Compiles `GET_REMAINING_BUDGET`, `CHECK_BUDGET`, `SET_CATEGORY_BUDGET`, `SET_OVERALL_BUDGET`, and runs the `<80%`, `=80%`, and `>100%` PL/SQL verification block.

### Step 2: Verify Oracle Connectivity
```powershell
python backend/database.py
```
Expected output when configured and running:
`[SUCCESS] Successfully connected to Oracle Database (...)`

### Step 3: Start the Flask Server
```powershell
python backend/app.py
```
Open your browser and navigate to:
- **Application**: `http://127.0.0.1:5000/` (redirects to `/templates/dashboard.html`)
- **DB Health Endpoint**: `http://127.0.0.1:5000/api/health/db`

---

## 17. Testing Results

Automated verification was executed using Python's `unittest` suite (`python -m unittest discover -s tests -v`) with an in-memory Oracle/PLSQL cursor test double (since a live local Oracle instance was not running in the build environment):

- **Total Automated Tests Executed**: **29**
- **Passed**: **29 / 29 (`OK` in 2.949s)**
- **Failed**: **0**

| Test Module | Cases | Coverage |
|---|---|---|
| `tests/test_expense_management.py` | 6 | Add income/expense, reject zero/negative/invalid inputs, edit, delete, search/filters, `:param` SQL injection safety |
| `tests/test_budget_management.py` | 6 | `CHECK_BUDGET` below 80% (`OK`), at 80% (`WARNING`), above 100% (`EXCEEDED`), `GET_REMAINING_BUDGET`, overall & category upserts |
| `tests/test_dashboard.py` | 4 | Dashboard KPIs, total savings, multi-month trends, month filter switching, automatic updates after add/delete |
| `tests/test_reports.py` | 3 | `pandas` monthly/yearly/category aggregations, highest spending category, date range validation, CSV exports |
| `tests/test_categorizer.py` | 4 | Keyword matching (`Food`, `Travel`, `Shopping`, `Bills`, `Healthcare`), word-boundary safety, unknown descriptions, manual override |
| `tests/test_security_and_auth.py` | 3 | Salted PBKDF2-HMAC-SHA256 hashing, register/login SQLi safety, `ORACLE_PASSWORD` error redaction |
| `tests/test_complete_e2e.py` | 3 | Full 12-step end-to-end user journey, JSON 400/404/405 API error handlers, responsive CSS & SQL script checks |

**Database Connectivity Fail-Safe Check**: Running `python backend/database.py` without `.env` credentials cleanly exited with code `1` and reported `ConfigurationError` without falling back to SQLite.

---

## 18. Future Scope

- **Full Login & Multi-User Session UI**: Add dedicated Sign In / Sign Up pages wired to the existing `/api/auth/*` PBKDF2 authentication endpoints so each user sees isolated budgets and transactions.
- **Recurring Expenses & Bill Reminders**: Schedule automatic monthly entries for fixed bills (rent, subscriptions, utilities).
- **Receipt OCR & Bank Statement Import**: Upload PDF/CSV bank statements or receipt images for automated parsing and batch insertion into Oracle.
- **Email / Push Budget Alerts**: Trigger email notifications automatically when `CHECK_BUDGET` returns `WARNING` or `EXCEEDED`.
- **Forecasting**: Add time-series expense forecasting in `pandas`/`scikit-learn` based on historical monthly spending.

---

## 19. Conclusion

The **Personal Expense Tracker and Budget Analysis System** successfully integrates a responsive **HTML/CSS/JavaScript + Chart.js** frontend with a **Python Flask** backend, **pandas** analytics, and an **Oracle Database + PL/SQL** data tier. By enforcing business rules inside Oracle (`CHECK_BUDGET`, `GET_REMAINING_BUDGET`, `CHECK` constraints), protecting credentials via `.env`, using parameterized queries throughout, and validating all user inputs, the system provides a reliable, secure, and visually intuitive solution for personal financial planning and budget control.
