# Banking Transaction Processing System — ER Diagram

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    CUSTOMERS ||--o{ ACCOUNTS : owns
    ACCOUNTS ||--o{ TRANSACTIONS : sends
    ACCOUNTS ||--o{ TRANSACTIONS : receives
    TRANSACTIONS ||--o{ TRANSACTION_AUDIT : has

    CUSTOMERS {
        bigint customer_id PK
        varchar full_name
        varchar email UK
        varchar phone
        varchar address
        timestamp created_at
    }

    ACCOUNTS {
        bigint account_id PK
        bigint customer_id FK
        varchar account_number UK
        varchar account_type
        decimal balance
        varchar status
        timestamp created_at
    }

    TRANSACTIONS {
        bigint transaction_id PK
        bigint from_account_id FK
        bigint to_account_id FK
        varchar transaction_type
        decimal amount
        varchar status
        varchar description
        timestamp created_at
        varchar idempotency_key UK
    }

    TRANSACTION_AUDIT {
        bigint audit_id PK
        bigint transaction_id FK
        varchar action
        text details
        timestamp created_at
    }

    FAILED_TRANSACTIONS {
        bigint failed_id PK
        bigint transaction_id
        text error_message
        timestamp attempted_at
    }

    IDEMPOTENCY_KEY_LOCKS {
        varchar idempotency_key PK
        timestamp created_at
    }
```

## 2. Relationship Description

1. One customer can own multiple accounts.
2. One account can send multiple transactions.
3. One account can receive multiple transactions.
4. One transaction can have multiple audit records.
5. Failed transactions store information about unsuccessful transaction attempts.
6. Idempotency key locks coordinate requests using the same idempotency key to prevent duplicate processing.

## 3. Primary Keys and Constraints

- `customer_id`: Primary key of CUSTOMERS.
- `account_id`: Primary key of ACCOUNTS.
- `transaction_id`: Primary key of TRANSACTIONS.
- `audit_id`: Primary key of TRANSACTION_AUDIT.
- `failed_id`: Primary key of FAILED_TRANSACTIONS.
- `idempotency_key`: Primary key of IDEMPOTENCY_KEY_LOCKS and unique key in TRANSACTIONS.
- Customer email and account number are unique.

## 4. Database Design Notes

- Customer and account records maintain ownership information.
- Transaction records store deposit, withdrawal, and transfer details.
- Transaction audit records provide a history of successful transaction activities.
- Failed transaction records store error information for unsuccessful attempts.
- Idempotency key locks coordinate concurrent requests that use the same key.
- Foreign keys maintain relationships between the relevant database entities.

## 5. Database Constraints and Integrity

The database uses the following constraints to maintain data integrity:

- Customer email addresses must be unique.
- Account numbers must be unique.
- Account balances cannot be negative (`CHECK balance >= 0`).
- Transaction amounts must be greater than zero (`CHECK amount > 0`).
- Transaction idempotency keys are unique when provided.
- Account records reference existing customers.
- Transactions reference existing source and destination accounts when those account IDs are provided.
- Transaction audit records must reference an existing transaction.
- Failed transaction records can exist without a transaction ID because unsuccessful attempts may occur before a transaction record is created.

### Important Design Note

The `failed_transactions` and `idempotency_key_locks` tables do not have foreign key relationships in the current schema. Their purpose is failure tracking and idempotency coordination, respectively.
