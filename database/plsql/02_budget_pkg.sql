-- ============================================================================
-- Personal Expense Tracker & Budget Analysis System
-- File: database/plsql/02_budget_pkg.sql
-- Target RDBMS: Oracle Database (Oracle SQL & PL/SQL)
-- Description:
--   1. PL/SQL Function:  GET_REMAINING_BUDGET
--   2. PL/SQL Procedure: CHECK_BUDGET (with 80% warning & >100% exceeded alerts)
--   3. PL/SQL Procedure: SET_CATEGORY_BUDGET (upsert category-wise limit)
--   4. PL/SQL Procedure: SET_OVERALL_BUDGET (upsert monthly overall cap)
--   5. PL/SQL Anonymous Test Block (<80%, =80%, >100% scenarios)
-- Prerequisite: Run database/schema.sql and database/sample_data.sql first.
-- ============================================================================

-- Ensure OVERALL_BUDGETS table & sequence exist if upgrading an earlier schema
DECLARE
    v_cnt NUMBER;
BEGIN
    SELECT COUNT(*) INTO v_cnt FROM user_tables WHERE table_name = 'OVERALL_BUDGETS';
    IF v_cnt = 0 THEN
        EXECUTE IMMEDIATE '
            CREATE TABLE overall_budgets (
                overall_budget_id NUMBER(10)    CONSTRAINT pk_overall_budgets PRIMARY KEY,
                user_id           NUMBER(10)    CONSTRAINT nn_ob_user_id NOT NULL,
                monthly_budget    NUMBER(12, 2) CONSTRAINT nn_ob_limit NOT NULL,
                budget_month      VARCHAR2(7)   CONSTRAINT nn_ob_month NOT NULL,
                updated_at        TIMESTAMP     DEFAULT SYSTIMESTAMP CONSTRAINT nn_ob_updated_at NOT NULL,
                CONSTRAINT fk_ob_user       FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
                CONSTRAINT chk_ob_limit     CHECK (monthly_budget > 0),
                CONSTRAINT chk_ob_month     CHECK (REGEXP_LIKE(budget_month, ''^\d{4}-(0[1-9]|1[0-2])$'')),
                CONSTRAINT uq_ob_user_month UNIQUE (user_id, budget_month)
            )';
    END IF;

    SELECT COUNT(*) INTO v_cnt FROM user_sequences WHERE sequence_name = 'SEQ_OVERALL_BUDGETS_ID';
    IF v_cnt = 0 THEN
        EXECUTE IMMEDIATE 'CREATE SEQUENCE seq_overall_budgets_id START WITH 1 INCREMENT BY 1 NOCACHE NOCYCLE';
    END IF;
END;
/

-- ============================================================================
-- 1. Function: GET_REMAINING_BUDGET
--    Returns (monthly_limit - total_expenses) for a user, category, and month.
--    Negative result indicates amount spent over the monthly budget limit.
-- ============================================================================
CREATE OR REPLACE FUNCTION get_remaining_budget (
    p_user_id      IN NUMBER,
    p_category_id  IN NUMBER,
    p_budget_month IN VARCHAR2 DEFAULT TO_CHAR(SYSDATE, 'YYYY-MM')
) RETURN NUMBER
IS
    v_month VARCHAR2(7);
    v_limit NUMBER(12, 2) := 0;
    v_spent NUMBER(12, 2) := 0;
BEGIN
    v_month := NVL(TRIM(p_budget_month), TO_CHAR(SYSDATE, 'YYYY-MM'));

    SELECT NVL(MAX(monthly_limit), 0)
      INTO v_limit
      FROM budgets
     WHERE user_id      = p_user_id
       AND category_id  = p_category_id
       AND budget_month = v_month;

    SELECT NVL(SUM(amount), 0)
      INTO v_spent
      FROM transactions
     WHERE user_id          = p_user_id
       AND category_id      = p_category_id
       AND transaction_type = 'Expense'
       AND TO_CHAR(transaction_date, 'YYYY-MM') = v_month;

    RETURN ROUND(v_limit - v_spent, 2);
END get_remaining_budget;
/

-- ============================================================================
-- 2. Procedure: CHECK_BUDGET
--    Accepts user_id and category_id (plus optional budget_month defaulting to
--    current month), calculates expenses, fetches budget limit, computes
--    remaining budget via GET_REMAINING_BUDGET, and outputs alert level/message.
-- ============================================================================
CREATE OR REPLACE PROCEDURE check_budget (
    p_user_id          IN  NUMBER,
    p_category_id      IN  NUMBER,
    p_total_spent      OUT NUMBER,
    p_monthly_limit    OUT NUMBER,
    p_remaining_budget OUT NUMBER,
    p_utilization_pct  OUT NUMBER,
    p_alert_level      OUT VARCHAR2,
    p_alert_message    OUT VARCHAR2,
    p_budget_month     IN  VARCHAR2 DEFAULT TO_CHAR(SYSDATE, 'YYYY-MM')
)
IS
    v_month         VARCHAR2(7);
    v_category_name VARCHAR2(100);
BEGIN
    v_month := NVL(TRIM(p_budget_month), TO_CHAR(SYSDATE, 'YYYY-MM'));

    -- Verify category exists
    SELECT category_name
      INTO v_category_name
      FROM categories
     WHERE category_id = p_category_id;

    -- 1. Calculate total monthly expenses for this user & category
    SELECT NVL(SUM(amount), 0)
      INTO p_total_spent
      FROM transactions
     WHERE user_id          = p_user_id
       AND category_id      = p_category_id
       AND transaction_type = 'Expense'
       AND TO_CHAR(transaction_date, 'YYYY-MM') = v_month;

    -- 2. Fetch monthly budget limit
    BEGIN
        SELECT monthly_limit
          INTO p_monthly_limit
          FROM budgets
         WHERE user_id      = p_user_id
           AND category_id  = p_category_id
           AND budget_month = v_month;
    EXCEPTION
        WHEN NO_DATA_FOUND THEN
            p_monthly_limit    := 0;
            p_remaining_budget := ROUND(0 - p_total_spent, 2);
            p_utilization_pct  := 0;
            p_alert_level      := 'NO_BUDGET';
            p_alert_message    := 'No monthly budget set for ' || v_category_name || ' (' || v_month || ').';
            RETURN;
    END;

    -- 3. Calculate remaining budget using stored function
    p_remaining_budget := get_remaining_budget(p_user_id, p_category_id, v_month);

    -- 4. Calculate utilization percentage & generate threshold alerts
    IF p_monthly_limit > 0 THEN
        p_utilization_pct := ROUND((p_total_spent / p_monthly_limit) * 100, 2);
    ELSE
        p_utilization_pct := 0;
    END IF;

    IF p_utilization_pct > 100 THEN
        p_alert_level   := 'EXCEEDED';
        p_alert_message := 'EXCEEDED: ' || v_category_name || ' spending (' ||
                           TO_CHAR(p_total_spent, 'FM999,999,990.00') || ') exceeded the ' ||
                           TO_CHAR(p_monthly_limit, 'FM999,999,990.00') || ' budget (' ||
                           TO_CHAR(p_utilization_pct, 'FM990.00') || '% used; ' ||
                           TO_CHAR(ABS(p_remaining_budget), 'FM999,999,990.00') || ' over limit).';
    ELSIF p_utilization_pct >= 80 THEN
        p_alert_level   := 'WARNING';
        p_alert_message := 'WARNING: ' || v_category_name || ' spending has reached ' ||
                           TO_CHAR(p_utilization_pct, 'FM990.00') || '% of the ' ||
                           TO_CHAR(p_monthly_limit, 'FM999,999,990.00') || ' budget (' ||
                           TO_CHAR(p_remaining_budget, 'FM999,999,990.00') || ' remaining).';
    ELSE
        p_alert_level   := 'OK';
        p_alert_message := 'ON TRACK: ' || v_category_name || ' is at ' ||
                           TO_CHAR(p_utilization_pct, 'FM990.00') || '% (' ||
                           TO_CHAR(p_remaining_budget, 'FM999,999,990.00') || ' remaining).';
    END IF;

EXCEPTION
    WHEN NO_DATA_FOUND THEN
        RAISE_APPLICATION_ERROR(-20001, 'Category ID ' || p_category_id || ' was not found.');
END check_budget;
/

-- ============================================================================
-- 3. Procedure: SET_CATEGORY_BUDGET
--    Creates or updates a category-wise monthly budget limit.
-- ============================================================================
CREATE OR REPLACE PROCEDURE set_category_budget (
    p_user_id       IN NUMBER,
    p_category_id   IN NUMBER,
    p_monthly_limit IN NUMBER,
    p_budget_month  IN VARCHAR2 DEFAULT TO_CHAR(SYSDATE, 'YYYY-MM')
)
IS
    v_month    VARCHAR2(7);
    v_cat_type VARCHAR2(20);
BEGIN
    IF p_monthly_limit IS NULL OR p_monthly_limit <= 0 THEN
        RAISE_APPLICATION_ERROR(-20002, 'Monthly limit must be greater than zero.');
    END IF;

    v_month := NVL(TRIM(p_budget_month), TO_CHAR(SYSDATE, 'YYYY-MM'));
    IF NOT REGEXP_LIKE(v_month, '^\d{4}-(0[1-9]|1[0-2])$') THEN
        RAISE_APPLICATION_ERROR(-20003, 'Budget month must be in YYYY-MM format.');
    END IF;

    SELECT category_type
      INTO v_cat_type
      FROM categories
     WHERE category_id = p_category_id;

    IF v_cat_type <> 'Expense' THEN
        RAISE_APPLICATION_ERROR(-20004, 'Budgets can only be assigned to Expense categories.');
    END IF;

    MERGE INTO budgets b
    USING (
        SELECT p_user_id AS user_id,
               p_category_id AS category_id,
               v_month AS budget_month
          FROM dual
    ) src
    ON (
        b.user_id = src.user_id
        AND b.category_id = src.category_id
        AND b.budget_month = src.budget_month
    )
    WHEN MATCHED THEN
        UPDATE SET b.monthly_limit = ROUND(p_monthly_limit, 2)
    WHEN NOT MATCHED THEN
        INSERT (budget_id, user_id, category_id, monthly_limit, budget_month)
        VALUES (seq_budgets_id.NEXTVAL, p_user_id, p_category_id, ROUND(p_monthly_limit, 2), v_month);

EXCEPTION
    WHEN NO_DATA_FOUND THEN
        RAISE_APPLICATION_ERROR(-20005, 'Category ID ' || p_category_id || ' does not exist.');
END set_category_budget;
/

-- ============================================================================
-- 4. Procedure: SET_OVERALL_BUDGET
--    Creates or updates the user's overall monthly spending cap.
-- ============================================================================
CREATE OR REPLACE PROCEDURE set_overall_budget (
    p_user_id        IN NUMBER,
    p_monthly_budget IN NUMBER,
    p_budget_month   IN VARCHAR2 DEFAULT TO_CHAR(SYSDATE, 'YYYY-MM')
)
IS
    v_month VARCHAR2(7);
BEGIN
    IF p_monthly_budget IS NULL OR p_monthly_budget <= 0 THEN
        RAISE_APPLICATION_ERROR(-20006, 'Overall monthly budget must be greater than zero.');
    END IF;

    v_month := NVL(TRIM(p_budget_month), TO_CHAR(SYSDATE, 'YYYY-MM'));
    IF NOT REGEXP_LIKE(v_month, '^\d{4}-(0[1-9]|1[0-2])$') THEN
        RAISE_APPLICATION_ERROR(-20007, 'Budget month must be in YYYY-MM format.');
    END IF;

    MERGE INTO overall_budgets ob
    USING (
        SELECT p_user_id AS user_id,
               v_month AS budget_month
          FROM dual
    ) src
    ON (
        ob.user_id = src.user_id
        AND ob.budget_month = src.budget_month
    )
    WHEN MATCHED THEN
        UPDATE SET ob.monthly_budget = ROUND(p_monthly_budget, 2),
                   ob.updated_at     = SYSTIMESTAMP
    WHEN NOT MATCHED THEN
        INSERT (overall_budget_id, user_id, monthly_budget, budget_month)
        VALUES (seq_overall_budgets_id.NEXTVAL, p_user_id, ROUND(p_monthly_budget, 2), v_month);
END set_overall_budget;
/

-- ============================================================================
-- 5. PL/SQL Test Script for CHECK_BUDGET & GET_REMAINING_BUDGET
--    Tests: (1) Spending < 80%, (2) Spending = 80%, (3) Spending > 100%
--    Uses ROLLBACK at end so sample data remains unmodified.
-- ============================================================================
SET SERVEROUTPUT ON;
DECLARE
    v_user_id      NUMBER;
    v_cat_id       NUMBER;
    v_spent        NUMBER;
    v_limit        NUMBER;
    v_remaining    NUMBER;
    v_pct          NUMBER;
    v_level        VARCHAR2(30);
    v_msg          VARCHAR2(500);
    v_test_month   CONSTANT VARCHAR2(7) := '2026-06';
BEGIN
    SELECT user_id INTO v_user_id FROM users WHERE username = 'krishna_bansal';
    SELECT category_id INTO v_cat_id FROM categories WHERE category_name = 'Food & Dining' AND category_type = 'Expense';

    -- Set test budget limit to 500.00 for 2026-06
    set_category_budget(v_user_id, v_cat_id, 500.00, v_test_month);

    -- Case 1: Spending below 80% ($300 / $500 = 60%)
    INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
    VALUES (seq_transactions_id.NEXTVAL, v_user_id, v_cat_id, 300.00, 'Expense', 'Test Case 1 - 60%', TO_DATE('2026-06-05', 'YYYY-MM-DD'));

    check_budget(v_user_id, v_cat_id, v_spent, v_limit, v_remaining, v_pct, v_level, v_msg, v_test_month);
    DBMS_OUTPUT.PUT_LINE('--- Case 1 (< 80%) ---');
    DBMS_OUTPUT.PUT_LINE('Level=' || v_level || ' | Spent=' || v_spent || ' | Limit=' || v_limit || ' | Remaining=' || v_remaining || ' | Pct=' || v_pct || '%');
    DBMS_OUTPUT.PUT_LINE(v_msg);

    -- Case 2: Spending at 80% (+$100 => $400 / $500 = 80%)
    INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
    VALUES (seq_transactions_id.NEXTVAL, v_user_id, v_cat_id, 100.00, 'Expense', 'Test Case 2 - 80%', TO_DATE('2026-06-12', 'YYYY-MM-DD'));

    check_budget(v_user_id, v_cat_id, v_spent, v_limit, v_remaining, v_pct, v_level, v_msg, v_test_month);
    DBMS_OUTPUT.PUT_LINE('--- Case 2 (= 80%) ---');
    DBMS_OUTPUT.PUT_LINE('Level=' || v_level || ' | Spent=' || v_spent || ' | Limit=' || v_limit || ' | Remaining=' || v_remaining || ' | Pct=' || v_pct || '%');
    DBMS_OUTPUT.PUT_LINE(v_msg);

    -- Case 3: Spending above 100% (+$175 => $575 / $500 = 115%)
    INSERT INTO transactions (transaction_id, user_id, category_id, amount, transaction_type, description, transaction_date)
    VALUES (seq_transactions_id.NEXTVAL, v_user_id, v_cat_id, 175.00, 'Expense', 'Test Case 3 - 115%', TO_DATE('2026-06-20', 'YYYY-MM-DD'));

    check_budget(v_user_id, v_cat_id, v_spent, v_limit, v_remaining, v_pct, v_level, v_msg, v_test_month);
    DBMS_OUTPUT.PUT_LINE('--- Case 3 (> 100%) ---');
    DBMS_OUTPUT.PUT_LINE('Level=' || v_level || ' | Spent=' || v_spent || ' | Limit=' || v_limit || ' | Remaining=' || v_remaining || ' | Pct=' || v_pct || '%');
    DBMS_OUTPUT.PUT_LINE(v_msg);

    ROLLBACK;
END;
/
