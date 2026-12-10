-- ============================================================================
-- Personal Expense Tracker & Budget Analysis System
-- File: database/schema.sql
-- Target RDBMS: Oracle Database (Oracle SQL)
-- Description: Defines tables, primary/foreign keys, constraints, sequences,
--              and performance indexes.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Optional Cleanup (Uncomment and run with F5 if recreating from scratch)
-- ----------------------------------------------------------------------------
-- DROP TABLE overall_budgets CASCADE CONSTRAINTS;
-- DROP TABLE budgets CASCADE CONSTRAINTS;
-- DROP TABLE transactions CASCADE CONSTRAINTS;
-- DROP TABLE categories CASCADE CONSTRAINTS;
-- DROP TABLE users CASCADE CONSTRAINTS;
-- DROP SEQUENCE seq_overall_budgets_id;
-- DROP SEQUENCE seq_budgets_id;
-- DROP SEQUENCE seq_transactions_id;
-- DROP SEQUENCE seq_categories_id;
-- DROP SEQUENCE seq_users_id;

-- ============================================================================
-- 1. USERS Table
-- ============================================================================
CREATE TABLE users (
    user_id     NUMBER(10)      CONSTRAINT pk_users PRIMARY KEY,
    username    VARCHAR2(50)    CONSTRAINT nn_users_username NOT NULL,
    email       VARCHAR2(120)   CONSTRAINT nn_users_email NOT NULL,
    password    VARCHAR2(255)   CONSTRAINT nn_users_password NOT NULL,
    created_at  TIMESTAMP       DEFAULT SYSTIMESTAMP CONSTRAINT nn_users_created_at NOT NULL,
    CONSTRAINT uq_users_username UNIQUE (username),
    CONSTRAINT uq_users_email    UNIQUE (email),
    CONSTRAINT chk_users_email   CHECK (REGEXP_LIKE(email, '^[^@]+@[^@]+\.[^@]+$'))
);

-- ============================================================================
-- 2. CATEGORIES Table
-- ============================================================================
CREATE TABLE categories (
    category_id     NUMBER(10)      CONSTRAINT pk_categories PRIMARY KEY,
    category_name   VARCHAR2(100)   CONSTRAINT nn_categories_name NOT NULL,
    category_type   VARCHAR2(20)    CONSTRAINT nn_categories_type NOT NULL,
    CONSTRAINT chk_categories_type CHECK (category_type IN ('Income', 'Expense')),
    CONSTRAINT uq_categories_name_type UNIQUE (category_name, category_type)
);

-- ============================================================================
-- 3. TRANSACTIONS Table
-- ============================================================================
CREATE TABLE transactions (
    transaction_id   NUMBER(10)      CONSTRAINT pk_transactions PRIMARY KEY,
    user_id          NUMBER(10)      CONSTRAINT nn_tx_user_id NOT NULL,
    category_id      NUMBER(10)      CONSTRAINT nn_tx_category_id NOT NULL,
    amount           NUMBER(12, 2)   CONSTRAINT nn_tx_amount NOT NULL,
    transaction_type VARCHAR2(20)    CONSTRAINT nn_tx_type NOT NULL,
    description      VARCHAR2(255)   CONSTRAINT nn_tx_description NOT NULL,
    transaction_date DATE            DEFAULT SYSDATE CONSTRAINT nn_tx_date NOT NULL,
    created_at       TIMESTAMP       DEFAULT SYSTIMESTAMP CONSTRAINT nn_tx_created_at NOT NULL,
    CONSTRAINT fk_tx_user     FOREIGN KEY (user_id)     REFERENCES users (user_id) ON DELETE CASCADE,
    CONSTRAINT fk_tx_category FOREIGN KEY (category_id) REFERENCES categories (category_id),
    CONSTRAINT chk_tx_amount  CHECK (amount > 0),
    CONSTRAINT chk_tx_type    CHECK (transaction_type IN ('Income', 'Expense'))
);

-- ============================================================================
-- 4. BUDGETS Table
-- ============================================================================
CREATE TABLE budgets (
    budget_id      NUMBER(10)      CONSTRAINT pk_budgets PRIMARY KEY,
    user_id        NUMBER(10)      CONSTRAINT nn_budgets_user_id NOT NULL,
    category_id    NUMBER(10)      CONSTRAINT nn_budgets_category_id NOT NULL,
    monthly_limit  NUMBER(12, 2)   CONSTRAINT nn_budgets_limit NOT NULL,
    budget_month   VARCHAR2(7)     CONSTRAINT nn_budgets_month NOT NULL,
    created_at     TIMESTAMP       DEFAULT SYSTIMESTAMP CONSTRAINT nn_budgets_created_at NOT NULL,
    CONSTRAINT fk_budgets_user     FOREIGN KEY (user_id)     REFERENCES users (user_id) ON DELETE CASCADE,
    CONSTRAINT fk_budgets_category FOREIGN KEY (category_id) REFERENCES categories (category_id),
    CONSTRAINT chk_budgets_limit   CHECK (monthly_limit > 0),
    CONSTRAINT chk_budgets_month   CHECK (REGEXP_LIKE(budget_month, '^\d{4}-(0[1-9]|1[0-2])$')),
    CONSTRAINT uq_budgets_user_cat_month UNIQUE (user_id, category_id, budget_month)
);

-- ============================================================================
-- 4b. OVERALL_BUDGETS Table (User-Level Monthly Budget Cap)
-- ============================================================================
CREATE TABLE overall_budgets (
    overall_budget_id NUMBER(10)    CONSTRAINT pk_overall_budgets PRIMARY KEY,
    user_id           NUMBER(10)    CONSTRAINT nn_ob_user_id NOT NULL,
    monthly_budget    NUMBER(12, 2) CONSTRAINT nn_ob_limit NOT NULL,
    budget_month      VARCHAR2(7)   CONSTRAINT nn_ob_month NOT NULL,
    updated_at        TIMESTAMP     DEFAULT SYSTIMESTAMP CONSTRAINT nn_ob_updated_at NOT NULL,
    CONSTRAINT fk_ob_user        FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
    CONSTRAINT chk_ob_limit      CHECK (monthly_budget > 0),
    CONSTRAINT chk_ob_month      CHECK (REGEXP_LIKE(budget_month, '^\d{4}-(0[1-9]|1[0-2])$')),
    CONSTRAINT uq_ob_user_month  UNIQUE (user_id, budget_month)
);

-- ============================================================================
-- 5. Sequences for Primary Key Generation
-- ============================================================================
CREATE SEQUENCE seq_users_id
    START WITH 1
    INCREMENT BY 1
    NOCACHE
    NOCYCLE;

CREATE SEQUENCE seq_categories_id
    START WITH 1
    INCREMENT BY 1
    NOCACHE
    NOCYCLE;

CREATE SEQUENCE seq_transactions_id
    START WITH 1
    INCREMENT BY 1
    NOCACHE
    NOCYCLE;

CREATE SEQUENCE seq_budgets_id
    START WITH 1
    INCREMENT BY 1
    NOCACHE
    NOCYCLE;

CREATE SEQUENCE seq_overall_budgets_id
    START WITH 1
    INCREMENT BY 1
    NOCACHE
    NOCYCLE;

-- ============================================================================
-- 6. Indexes for Query & Join Performance
-- ============================================================================
CREATE INDEX idx_tx_user_date      ON transactions (user_id, transaction_date);
CREATE INDEX idx_tx_category_id    ON transactions (category_id);
CREATE INDEX idx_tx_type           ON transactions (transaction_type);
CREATE INDEX idx_budgets_user_mon  ON budgets (user_id, budget_month);
