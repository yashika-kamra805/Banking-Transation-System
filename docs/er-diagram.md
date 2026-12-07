# Finora – Banking Transaction Processing System: ER Diagram

This diagram documents the tables created by `database/schema.sql`. The main database is `banking_db`; benchmark summaries are stored separately in `banking_performance_db`.

## 1. Main Database ER Diagram

```mermaid
erDiagram
    CUSTOMERS ||--o{ ACCOUNTS : owns
    CUSTOMERS o|--o| APP_USERS : login_account
    ACCOUNTS o|--o{ TRANSACTIONS : source_account
    ACCOUNTS o|--o{ TRANSACTIONS : destination_account
    TRANSACTIONS ||--o{ TRANSACTION_AUDIT : has

    CUSTOMERS {
        int customer_id PK
        string full_name
        string email UK
        string phone
        string address
        string created_at
    }

    ACCOUNTS {
        int account_id PK
        int customer_id FK
        string account_number UK
        string account_type
        decimal balance
        string status
        string created_at
    }

    TRANSACTIONS {
        int transaction_id PK
        int from_account_id FK
        int to_account_id FK
        string transaction_type
        decimal amount
        string status
        string description
        string created_at
        string idempotency_key UK
    }

    TRANSACTION_AUDIT {
        int audit_id PK
        int transaction_id FK
        string action
        string details
        string created_at
    }

    FAILED_TRANSACTIONS {
        int failed_id PK
        int transaction_id
        int account_id
        string transaction_type
        decimal amount
        string error_message
        string outcome
        string attempted_at
    }

    IDEMPOTENCY_KEY_LOCKS {
        string idempotency_key PK
        string created_at
    }

    APP_USERS {
        int user_id PK
        string username UK
        string password_hash
        string transaction_pin_hash
        string role
        int customer_id FK
        boolean active
        string created_at
    }
```

`FAILED_TRANSACTIONS` and `IDEMPOTENCY_KEY_LOCKS` are intentionally shown without relationship lines because the SQL schema does not declare foreign keys from these tables to other entities.

The `APP_USERS.customer_id` relationship is optional because an administrator account may not be linked to a customer. The `app_users.customer_id` column also has a unique constraint, allowing at most one login account per non-NULL customer ID. Its foreign-key and unique constraints are documented separately rather than combined into a Mermaid attribute marker.

## 2. Performance Results Database

The benchmark results are stored in a separate database and are not part of the customer/account transaction ER relationships.

```mermaid
erDiagram
    PERFORMANCE_BENCHMARK_RESULTS {
        int id PK
        string benchmark_name
        int worker_count
        int total_transactions
        int success_count
        int failed_count
        decimal duration_seconds
        decimal throughput_tps
        string created_at
    }
```

## 3. Relationship Description

1. **CUSTOMERS to ACCOUNTS (one-to-many):** A customer may own multiple accounts; each account belongs to one customer.

2. **CUSTOMERS to APP_USERS (optional one-to-one):** A customer login may reference one customer. Admin users may have `customer_id = NULL`. The unique key on `app_users.customer_id` prevents multiple non-NULL login rows for the same customer.

3. **ACCOUNTS to TRANSACTIONS (source):** A transaction may reference a source account; an account can be the source for many transactions. The source is nullable for deposits.

4. **ACCOUNTS to TRANSACTIONS (destination):** A transaction may reference a destination account; an account can be the destination for many transactions. The destination is nullable for withdrawals.

5. **TRANSACTIONS to TRANSACTION_AUDIT (one-to-many):** Each audit row references an existing transaction; a transaction can have multiple audit rows.

6. **FAILED_TRANSACTIONS:** Stores rejected/failed attempt details. `transaction_id` is nullable and deliberately has no foreign key because an attempt may fail before a transaction row exists. `account_id` is contextual data and is not declared as a foreign key in this schema.

7. **IDEMPOTENCY_KEY_LOCKS:** Stores keys used to coordinate idempotent requests. The table has no declared foreign key to `transactions`.

## 4. Keys and Constraints

| Table | Key / constraint | Column(s) |
|---|---|---|
| `customers` | Primary key | `customer_id` |
| `customers` | Unique | `email` |
| `accounts` | Primary key | `account_id` |
| `accounts` | Foreign key | `customer_id` → `customers.customer_id` |
| `accounts` | Unique | `account_number` |
| `accounts` | Check | `balance >= 0` |
| `transactions` | Primary key | `transaction_id` |
| `transactions` | Foreign keys | `from_account_id`, `to_account_id` → `accounts.account_id` |
| `transactions` | Unique | `idempotency_key` (multiple NULL values permitted by MySQL) |
| `transactions` | Check | `amount > 0` |
| `transaction_audit` | Primary key | `audit_id` |
| `transaction_audit` | Foreign key | `transaction_id` → `transactions.transaction_id` |
| `failed_transactions` | Primary key | `failed_id` |
| `failed_transactions` | Check | `outcome IN ('FAILED', 'REJECTED')` |
| `idempotency_key_locks` | Primary key | `idempotency_key` |
| `app_users` | Primary key | `user_id` |
| `app_users` | Unique | `username`, `customer_id` |
| `app_users` | Foreign key | `customer_id` → `customers.customer_id` |

## 5. Important Column Notes

- `transactions.from_account_id` and `transactions.to_account_id` are nullable to support deposit, withdrawal, and transfer shapes.
- `transactions.idempotency_key` is nullable; a non-NULL value must be unique.
- `failed_transactions.transaction_id` is nullable and has no foreign key.
- `failed_transactions.account_id`, `transaction_type`, and `amount` preserve context about an unsuccessful attempt even when no successful transaction row exists.
- `app_users.password_hash` stores a BCrypt password hash. `transaction_pin_hash` stores a BCrypt transaction PIN hash and is NULL until the customer configures a PIN.
- `app_users.customer_id` is NULL for an admin login and references `customers.customer_id` for a customer login.
- The performance results table belongs to `banking_performance_db`, not `banking_db`.

## 6. Source of Truth

The DDL in `database/schema.sql` is the source of truth for table names, column names, data types, nullability, keys, and constraints. Keep this diagram synchronized whenever that SQL file changes.
