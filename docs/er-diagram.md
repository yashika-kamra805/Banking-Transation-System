# Finora – Banking Transaction Processing System: ER Diagram

This document describes the database structure defined in `database/schema.sql`.
The current SQL schema contains **six tables**. It does not define an `APP_USERS`
table, so authentication/login data is not included in this database ER diagram.

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    CUSTOMERS ||--o{ ACCOUNTS : owns
    ACCOUNTS o|--o{ TRANSACTIONS : sends
    ACCOUNTS o|--o{ TRANSACTIONS : receives
    TRANSACTIONS ||--o{ TRANSACTION_AUDIT : has

    CUSTOMERS {
        bigint customer_id PK
        varchar_100 full_name
        varchar_100 email UK
        varchar_20 phone
        varchar_255 address
        timestamp created_at
    }

    ACCOUNTS {
        bigint account_id PK
        bigint customer_id FK
        varchar_30 account_number UK
        varchar_20 account_type
        decimal_15_2 balance
        varchar_20 status
        timestamp created_at
    }

    TRANSACTIONS {
        bigint transaction_id PK
        bigint from_account_id FK
        bigint to_account_id FK
        varchar_20 transaction_type
        decimal_15_2 amount
        varchar_20 status
        varchar_255 description
        timestamp created_at
        varchar_100 idempotency_key UK
    }

    TRANSACTION_AUDIT {
        bigint audit_id PK
        bigint transaction_id FK
        varchar_50 action
        text details
        timestamp created_at
    }

    FAILED_TRANSACTIONS {
        bigint failed_id PK
        bigint transaction_id
        text error_message
        varchar_20 outcome
        timestamp attempted_at
    }

    IDEMPOTENCY_KEY_LOCKS {
        varchar_100 idempotency_key PK
        timestamp created_at
    }
```

**Relationship and nullability notes**

- `accounts.customer_id` is required and references `customers.customer_id`.
- `transactions.from_account_id` and `transactions.to_account_id` are nullable foreign keys to `accounts.account_id`.
    - A deposit normally uses `to_account_id`.
    - A withdrawal normally uses `from_account_id`.
    - A transfer uses both account references.
- `transaction_audit.transaction_id` is required and references `transactions.transaction_id`.
- `failed_transactions.transaction_id` is nullable and is **not** a foreign key in the current SQL schema. A failure can be recorded even when the main transaction row was not created.
- `idempotency_key_locks` is a standalone coordination table. It has no foreign key relationship to `transactions`.

## 2. Relationship Description

1. **CUSTOMERS to ACCOUNTS (one-to-many):** One customer can own multiple bank accounts. Each account belongs to one customer.
2. **ACCOUNTS to TRANSACTIONS as source (one-to-many):** An account can be the source account for multiple transactions. A transaction may have no source account, such as a deposit.
3. **ACCOUNTS to TRANSACTIONS as destination (one-to-many):** An account can be the destination account for multiple transactions. A transaction may have no destination account, such as a withdrawal.
4. **TRANSACTIONS to TRANSACTION_AUDIT (one-to-many):** One transaction can have multiple audit records. Each audit record belongs to one transaction.
5. **FAILED_TRANSACTIONS:** Stores unsuccessful transaction-attempt details. Its `transaction_id` may be `NULL`; the schema does not declare a foreign key for this column.
6. **IDEMPOTENCY_KEY_LOCKS:** Stores idempotency keys used to coordinate requests. It is independent of the other tables at the database-relationship level.

## 3. Primary Keys, Foreign Keys and Unique Constraints

| Table | Key / constraint | Column |
|---|---|---|
| `customers` | Primary key | `customer_id` |
| `customers` | Unique | `email` |
| `accounts` | Primary key | `account_id` |
| `accounts` | Foreign key | `customer_id` → `customers.customer_id` |
| `accounts` | Unique | `account_number` |
| `transactions` | Primary key | `transaction_id` |
| `transactions` | Foreign key | `from_account_id` → `accounts.account_id` |
| `transactions` | Foreign key | `to_account_id` → `accounts.account_id` |
| `transactions` | Unique | `idempotency_key` |
| `transaction_audit` | Primary key | `audit_id` |
| `transaction_audit` | Foreign key | `transaction_id` → `transactions.transaction_id` |
| `failed_transactions` | Primary key | `failed_id` |
| `idempotency_key_locks` | Primary key | `idempotency_key` |

MySQL permits multiple `NULL` values in a unique index. Therefore, the nullable
`transactions.idempotency_key` can be omitted for rows where no key is supplied,
while non-NULL keys must be unique.

## 4. Database Design Notes

- `customers` stores customer profile details.
- `accounts` stores each customer's bank accounts, account type, current balance and status.
- `transactions` stores deposit, withdrawal and transfer records. The source and destination account references are optional to support different transaction types.
- `transaction_audit` stores audit actions and details associated with an existing transaction.
- `failed_transactions` records failed or rejected attempts, including the error message, outcome and attempt timestamp. The record can be saved independently of the main transaction row.
- `idempotency_key_locks` coordinates requests that use the same idempotency key and helps prevent duplicate processing.
- The schema declares foreign keys only for account ownership, transaction source/destination accounts, and transaction audit records.

## 5. Database Constraints and Integrity

The current `database/schema.sql` defines these constraints:

- Customer email addresses must be unique.
- Account numbers must be unique.
- Account balances must be non-negative: `CHECK (balance >= 0)`.
- Transaction amounts must be greater than zero: `CHECK (amount > 0)`.
- Failed transaction outcomes are restricted to `FAILED` or `REJECTED`.
- Each account must reference an existing customer.
- A non-NULL transaction source or destination account ID must reference an existing account.
- Each transaction audit record must reference an existing transaction.
- Transaction idempotency keys are unique when non-NULL.
- Each idempotency key lock is identified by its primary-key idempotency key.

## 6. Scope and Source of Truth

This ER diagram represents the six tables present in `database/schema.sql`:

1. `customers`
2. `accounts`
3. `transactions`
4. `transaction_audit`
5. `failed_transactions`
6. `idempotency_key_locks`

There is no `app_users` table in the supplied project SQL schema. Do not add it to
this diagram unless an `APP_USERS` table is added to `database/schema.sql` and
created in the database.

The SQL definition in `database/schema.sql` is the source of truth for table
columns, data types, nullability, keys and constraints. If the schema changes,
update this diagram to match it.
