# Finora – Database ER Diagram

This document reflects `database/schema.sql`. The main banking entities are in `banking_db`; benchmark summaries are stored separately in `banking_performance_db`.

## 1. Main Database

The main diagram uses a left-to-right flowchart layout so `TRANSACTION_AUDIT` appears to the right of `TRANSACTIONS`. The labels show the table columns and key markers. Relationship labels show cardinality and direction.

```mermaid
flowchart LR
    C["CUSTOMERS<br/>PK customer_id<br/>full_name<br/>email (UNIQUE)<br/>phone<br/>address<br/>created_at"]
    A["ACCOUNTS<br/>PK account_id<br/>FK customer_id<br/>account_number (UNIQUE)<br/>account_type<br/>balance<br/>status<br/>created_at"]
    T["TRANSACTIONS<br/>PK transaction_id<br/>FK from_account_id<br/>FK to_account_id<br/>transaction_type<br/>amount<br/>status<br/>description<br/>created_at<br/>idempotency_key (UNIQUE)"]
    TA["TRANSACTION_AUDIT<br/>PK audit_id<br/>FK transaction_id<br/>action<br/>details<br/>created_at"]

    U["APP_USERS<br/>PK user_id<br/>username (UNIQUE)<br/>password_hash<br/>transaction_pin_hash<br/>role<br/>FK customer_id (UNIQUE, nullable)<br/>active<br/>created_at"]

    F["FAILED_TRANSACTIONS<br/>PK failed_id<br/>transaction_id (nullable)<br/>account_id (nullable)<br/>transaction_type (nullable)<br/>amount (nullable)<br/>error_message<br/>outcome<br/>attempted_at"]

    I["IDEMPOTENCY_KEY_LOCKS<br/>PK idempotency_key<br/>created_at"]

    C -->|"1 : N owns"| A
    C -->|"0..1 : 0..1 login"| U
    A -->|"1 : N source account"| T
    A -->|"1 : N destination account"| T
    T -->|"1 : N audit entries"| TA

    classDef core fill:#eaf2ff,stroke:#426b9a,color:#172b4d
    classDef support fill:#f4f4f5,stroke:#777,color:#222
    class C,A,T,TA,U core
    class F,I support
```

`FAILED_TRANSACTIONS` and `IDEMPOTENCY_KEY_LOCKS` are shown as standalone support tables because the DDL does not declare foreign keys from them to other entities.

### Relationship notes

1. **CUSTOMERS → ACCOUNTS (one-to-many):** A customer may own multiple accounts; each account belongs to one customer.
2. **CUSTOMERS → APP_USERS (optional one-to-one):** A customer login may reference one customer. An administrator may have `customer_id = NULL`. The unique constraint on `app_users.customer_id` allows at most one non-NULL login row per customer.
3. **ACCOUNTS → TRANSACTIONS (source):** `from_account_id` references the source account and is nullable for deposits.
4. **ACCOUNTS → TRANSACTIONS (destination):** `to_account_id` references the destination account and is nullable for withdrawals.
5. **TRANSACTIONS → TRANSACTION_AUDIT (one-to-many):** Each audit row references one transaction; a transaction may have multiple audit rows.
6. **FAILED_TRANSACTIONS:** Stores failed/rejected attempt context. `transaction_id` and `account_id` are nullable and neither is declared as a foreign key in this schema.
7. **IDEMPOTENCY_KEY_LOCKS:** Stores coordination keys and has no declared foreign key to `transactions`.

## 2. Performance Results Database

The performance results database is separate from the customer/account transaction relationships.

```mermaid
erDiagram
    PERFORMANCE_BENCHMARK_RESULTS {
        BIGINT id PK
        VARCHAR benchmark_name
        INT worker_count
        INT total_transactions
        INT success_count
        INT failed_count
        DOUBLE duration_seconds
        DOUBLE throughput_tps
        TIMESTAMP created_at
    }
```

## 3. Keys and Constraints

| Table | Constraint | Column(s) |
|---|---|---|
| `customers` | Primary key | `customer_id` |
| `customers` | Unique | `email` |
| `accounts` | Primary key | `account_id` |
| `accounts` | Foreign key | `customer_id` → `customers.customer_id` |
| `accounts` | Unique | `account_number` |
| `accounts` | Check | `balance >= 0` |
| `transactions` | Primary key | `transaction_id` |
| `transactions` | Foreign keys | `from_account_id`, `to_account_id` → `accounts.account_id` |
| `transactions` | Unique | `idempotency_key` (multiple NULL values are permitted by MySQL) |
| `transactions` | Check | `amount > 0` |
| `transaction_audit` | Primary key | `audit_id` |
| `transaction_audit` | Foreign key | `transaction_id` → `transactions.transaction_id` |
| `failed_transactions` | Primary key | `failed_id` |
| `failed_transactions` | Check | `outcome IN ('FAILED', 'REJECTED')` |
| `idempotency_key_locks` | Primary key | `idempotency_key` |
| `app_users` | Primary key | `user_id` |
| `app_users` | Unique | `username`, `customer_id` |
| `app_users` | Foreign key | `customer_id` → `customers.customer_id` |
| `app_users` | Check | `role IN ('ADMIN', 'CUSTOMER')` |
| `performance_benchmark_results` | Primary key | `id` |
| `performance_benchmark_results` | Indexes | `created_at`, `worker_count` |
| `performance_benchmark_results` | Checks | Positive worker count; non-negative transaction and outcome counts |

## 4. Important Column Notes

- `transactions.from_account_id` and `transactions.to_account_id` are nullable to support deposit, withdrawal, and transfer operations.
- `transactions.idempotency_key` is nullable; non-NULL values must be unique.
- `failed_transactions.transaction_id` and `account_id` are nullable and intentionally have no foreign keys.
- `failed_transactions.transaction_type` and `amount` preserve context about an unsuccessful attempt even when no successful transaction row exists.
- `app_users.password_hash` stores a BCrypt password hash.
- `app_users.transaction_pin_hash` stores a BCrypt transaction-PIN hash and is NULL until the customer configures a PIN.
- `app_users.customer_id` is NULL for an admin login and references `customers.customer_id` for a customer login.
- `performance_benchmark_results` belongs to `banking_performance_db`, not `banking_db`.

## 5. Source of Truth

`database/schema.sql` is authoritative for table names, column names, SQL data types, nullability, keys, indexes, and constraints. Update this diagram whenever the DDL changes.
