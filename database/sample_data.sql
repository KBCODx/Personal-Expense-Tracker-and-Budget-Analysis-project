-- ============================================================================
-- Personal Expense Tracker & Budget Analysis System
-- File: database/sample_data.sql
-- Target RDBMS: Oracle Database (Oracle SQL)
-- Description: Inserts sample users, categories, transactions, and budgets,
--              and provides analytical Oracle SQL queries.
-- Prerequisite: Execute database/schema.sql first.
-- ============================================================================

-- ============================================================================
-- 1. Sample Users
-- ============================================================================
INSERT INTO users (user_id, username, email, password)
VALUES (seq_users_id.NEXTVAL, 'krishna_bansal', 'krishna@fintrack.local', 'pbkdf2:sha256:demo_hash_primary');

INSERT INTO users (user_id, username, email, password)
VALUES (seq_users_id.NEXTVAL, 'alex_morgan', 'alex.morgan@fintrack.local', 'pbkdf2:sha256:demo_hash_secondary');

-- ============================================================================
-- 2. Sample Categories (Income & Expense)
-- ============================================================================
-- Income Categories
INSERT INTO categories (category_id, category_name, category_type)
VALUES (seq_categories_id.NEXTVAL, 'Salary', 'Income');

INSERT INTO categories (category_id, category_name, category_type)
VALUES (seq_categories_id.NEXTVAL, 'Freelance', 'Income');

INSERT INTO categories (category_id, category_name, category_type)
VALUES (seq_categories_id.NEXTVAL, 'Investments', 'Income');

-- Expense Categories
INSERT INTO categories (category_id, category_name, category_type)
VALUES (seq_categories_id.NEXTVAL, 'Housing & Rent', 'Expense');

INSERT INTO categories (category_id, category_name, category_type)
VALUES (seq_categories_id.NEXTVAL, 'Food & Dining', 'Expense');

INSERT INTO categories (category_id, category_name, category_type)
VALUES (seq_categories_id.NEXTVAL, 'Transportation', 'Expense');

INSERT INTO categories (category_id, category_name, category_type)
VALUES (seq_categories_id.NEXTVAL, 'Utilities', 'Expense');

INSERT INTO categories (category_id, category_name, category_type)
VALUES (seq_categories_id.NEXTVAL, 'Shopping', 'Expense');

INSERT INTO categories (category_id, category_name, category_type)
VALUES (seq_categories_id.NEXTVAL, 'Healthcare', 'Expense');

INSERT INTO categories (category_id, category_name, category_type)
VALUES (seq_categories_id.NEXTVAL, 'Entertainment', 'Expense');

-- ============================================================================
-- 3. Sample Transactions (October, November, December 2026)
-- ============================================================================
-- October 2026
INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Salary' AND category_type = 'Income'),
    5800.00, 'Income', 'October Monthly Salary', TO_DATE('2026-10-01', 'YYYY-MM-DD')
);

INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Housing & Rent' AND category_type = 'Expense'),
    1350.00, 'Expense', 'October Apartment Rent', TO_DATE('2026-10-01', 'YYYY-MM-DD')
);

INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Food & Dining' AND category_type = 'Expense'),
    410.00, 'Expense', 'October Groceries & Dining', TO_DATE('2026-10-12', 'YYYY-MM-DD')
);

INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Utilities' AND category_type = 'Expense'),
    205.00, 'Expense', 'Power, Water & Fiber Internet', TO_DATE('2026-10-18', 'YYYY-MM-DD')
);

-- November 2026
INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Salary' AND category_type = 'Income'),
    5800.00, 'Income', 'November Monthly Salary', TO_DATE('2026-11-01', 'YYYY-MM-DD')
);

INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Housing & Rent' AND category_type = 'Expense'),
    1350.00, 'Expense', 'November Apartment Rent', TO_DATE('2026-11-01', 'YYYY-MM-DD')
);

INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Food & Dining' AND category_type = 'Expense'),
    465.00, 'Expense', 'November Groceries & Takeout', TO_DATE('2026-11-10', 'YYYY-MM-DD')
);

INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Transportation' AND category_type = 'Expense'),
    220.00, 'Expense', 'Metro Pass & Fuel', TO_DATE('2026-11-15', 'YYYY-MM-DD')
);

INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Shopping' AND category_type = 'Expense'),
    260.00, 'Expense', 'Home Desk & Accessories', TO_DATE('2026-11-22', 'YYYY-MM-DD')
);

-- December 2026
INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Salary' AND category_type = 'Income'),
    5800.00, 'Income', 'December Monthly Salary', TO_DATE('2026-12-01', 'YYYY-MM-DD')
);

INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Freelance' AND category_type = 'Income'),
    700.00, 'Income', 'Freelance UI Consultation', TO_DATE('2026-12-04', 'YYYY-MM-DD')
);

INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Housing & Rent' AND category_type = 'Expense'),
    1350.00, 'Expense', 'December Apartment Rent', TO_DATE('2026-12-01', 'YYYY-MM-DD')
);

INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Food & Dining' AND category_type = 'Expense'),
    184.50, 'Expense', 'Whole Foods Weekly Groceries', TO_DATE('2026-12-02', 'YYYY-MM-DD')
);

INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Utilities' AND category_type = 'Expense'),
    148.00, 'Expense', 'Electric & Water Utility Bill', TO_DATE('2026-12-03', 'YYYY-MM-DD')
);

INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Transportation' AND category_type = 'Expense'),
    165.00, 'Expense', 'Transit Pass & Fuel Refill', TO_DATE('2026-12-05', 'YYYY-MM-DD')
);

INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Shopping' AND category_type = 'Expense'),
    342.00, 'Expense', 'Winter Jacket & Boots', TO_DATE('2026-12-06', 'YYYY-MM-DD')
);

INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Healthcare' AND category_type = 'Expense'),
    135.00, 'Expense', 'Dental Checkup & Pharmacy', TO_DATE('2026-12-07', 'YYYY-MM-DD')
);

INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Food & Dining' AND category_type = 'Expense'),
    243.50, 'Expense', 'Dinner at Saffron Bistro & Coffee', TO_DATE('2026-12-08', 'YYYY-MM-DD')
);

INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Utilities' AND category_type = 'Expense'),
    92.00, 'Expense', 'Fiber Internet & Mobile Bundle', TO_DATE('2026-12-08', 'YYYY-MM-DD')
);

INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Entertainment' AND category_type = 'Expense'),
    215.00, 'Expense', 'Concert Tickets & Streaming', TO_DATE('2026-12-09', 'YYYY-MM-DD')
);

INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
VALUES (
    seq_transactions_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Transportation' AND category_type = 'Expense'),
    110.00, 'Expense', 'Airport Cab & Parking', TO_DATE('2026-12-10', 'YYYY-MM-DD')
);

-- ============================================================================
-- 4. Sample Budgets (December 2026)
-- ============================================================================
INSERT INTO budgets (budget_id, user_id, category_id, monthly_limit, budget_month)
VALUES (
    seq_budgets_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Housing & Rent' AND category_type = 'Expense'),
    1400.00, '2026-12'
);

INSERT INTO budgets (budget_id, user_id, category_id, monthly_limit, budget_month)
VALUES (
    seq_budgets_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Food & Dining' AND category_type = 'Expense'),
    600.00, '2026-12'
);

INSERT INTO budgets (budget_id, user_id, category_id, monthly_limit, budget_month)
VALUES (
    seq_budgets_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Transportation' AND category_type = 'Expense'),
    320.00, '2026-12'
);

INSERT INTO budgets (budget_id, user_id, category_id, monthly_limit, budget_month)
VALUES (
    seq_budgets_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Utilities' AND category_type = 'Expense'),
    260.00, '2026-12'
);

INSERT INTO budgets (budget_id, user_id, category_id, monthly_limit, budget_month)
VALUES (
    seq_budgets_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Shopping' AND category_type = 'Expense'),
    400.00, '2026-12'
);

INSERT INTO budgets (budget_id, user_id, category_id, monthly_limit, budget_month)
VALUES (
    seq_budgets_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Healthcare' AND category_type = 'Expense'),
    220.00, '2026-12'
);

INSERT INTO budgets (budget_id, user_id, category_id, monthly_limit, budget_month)
VALUES (
    seq_budgets_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    (SELECT category_id FROM categories WHERE category_name = 'Entertainment' AND category_type = 'Expense'),
    300.00, '2026-12'
);

-- Overall Monthly Budget Cap (December 2026)
INSERT INTO overall_budgets (overall_budget_id, user_id, monthly_budget, budget_month)
VALUES (
    seq_overall_budgets_id.NEXTVAL,
    (SELECT user_id FROM users WHERE username = 'krishna_bansal'),
    3500.00,
    '2026-12'
);

COMMIT;

-- ============================================================================
-- 5. Analytical Oracle SQL Queries
-- ============================================================================

-- Query 1: Total Income (for user 'krishna_bansal')
SELECT
    u.username,
    NVL(SUM(t.amount), 0) AS total_income
FROM users u
LEFT JOIN transactions t
    ON u.user_id = t.user_id
   AND t.transaction_type = 'Income'
WHERE u.username = 'krishna_bansal'
GROUP BY u.username;

-- Query 2: Total Expenses (for user 'krishna_bansal')
SELECT
    u.username,
    NVL(SUM(t.amount), 0) AS total_expenses
FROM users u
LEFT JOIN transactions t
    ON u.user_id = t.user_id
   AND t.transaction_type = 'Expense'
WHERE u.username = 'krishna_bansal'
GROUP BY u.username;

-- Query 3: Remaining Balance (Total Income - Total Expenses)
SELECT
    u.username,
    NVL(SUM(CASE WHEN t.transaction_type = 'Income'  THEN t.amount ELSE 0 END), 0) AS total_income,
    NVL(SUM(CASE WHEN t.transaction_type = 'Expense' THEN t.amount ELSE 0 END), 0) AS total_expenses,
    NVL(SUM(CASE WHEN t.transaction_type = 'Income'  THEN t.amount ELSE -t.amount END), 0) AS remaining_balance
FROM users u
LEFT JOIN transactions t
    ON u.user_id = t.user_id
WHERE u.username = 'krishna_bansal'
GROUP BY u.username;

-- Query 4: Monthly Spending Summary (Income, Expenses & Net Savings per Month)
SELECT
    TO_CHAR(t.transaction_date, 'YYYY-MM') AS month_key,
    TO_CHAR(t.transaction_date, 'Mon YYYY') AS month_label,
    NVL(SUM(CASE WHEN t.transaction_type = 'Income'  THEN t.amount ELSE 0 END), 0) AS monthly_income,
    NVL(SUM(CASE WHEN t.transaction_type = 'Expense' THEN t.amount ELSE 0 END), 0) AS monthly_expenses,
    NVL(SUM(CASE WHEN t.transaction_type = 'Income'  THEN t.amount ELSE -t.amount END), 0) AS net_balance
FROM transactions t
JOIN users u ON t.user_id = u.user_id
WHERE u.username = 'krishna_bansal'
GROUP BY TO_CHAR(t.transaction_date, 'YYYY-MM'), TO_CHAR(t.transaction_date, 'Mon YYYY')
ORDER BY month_key DESC;

-- Query 5: Category-Wise Spending vs. Monthly Budget (December 2026)
SELECT
    c.category_name,
    NVL(b.monthly_limit, 0) AS monthly_budget,
    NVL(SUM(t.amount), 0) AS total_spent,
    NVL(b.monthly_limit, 0) - NVL(SUM(t.amount), 0) AS remaining_budget,
    CASE
        WHEN NVL(b.monthly_limit, 0) > 0
        THEN ROUND((NVL(SUM(t.amount), 0) / b.monthly_limit) * 100, 2)
        ELSE 0
    END AS utilization_pct,
    CASE
        WHEN NVL(b.monthly_limit, 0) > 0 AND NVL(SUM(t.amount), 0) > b.monthly_limit THEN 'OVER BUDGET'
        WHEN NVL(b.monthly_limit, 0) > 0 AND NVL(SUM(t.amount), 0) >= b.monthly_limit * 0.80 THEN 'WARNING (>80%)'
        ELSE 'ON TRACK'
    END AS budget_status
FROM categories c
LEFT JOIN budgets b
    ON c.category_id = b.category_id
   AND b.budget_month = '2026-12'
   AND b.user_id = (SELECT user_id FROM users WHERE username = 'krishna_bansal')
LEFT JOIN transactions t
    ON c.category_id = t.category_id
   AND t.user_id = (SELECT user_id FROM users WHERE username = 'krishna_bansal')
   AND t.transaction_type = 'Expense'
   AND TO_CHAR(t.transaction_date, 'YYYY-MM') = '2026-12'
WHERE c.category_type = 'Expense'
GROUP BY c.category_name, b.monthly_limit
ORDER BY total_spent DESC;
