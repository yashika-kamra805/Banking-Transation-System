# Banking Transaction Processing System — Architecture

## 1. System Architecture

```mermaid
flowchart TD
    A[Client / Postman] --> B[Spring Boot Application]

    B --> C[REST Controllers]

    C --> D[Customer Controller]
    C --> E[Account Controller]
    C --> F[Transaction Controller]
    C --> G[Health Controller]

    D --> H[Service Layer]
    E --> H
    F --> H
    G --> I[Database Health Check]

    H --> J[Repository / JDBC Layer]
    J --> K[(MySQL Database)]

    K --> L[Customers]
    K --> M[Accounts]
    K --> N[Transactions]
    K --> O[Transaction Audit]
    K --> P[Failed Transactions]
    K --> Q[Idempotency Key Locks]

    H --> R[Structured Logging]
```

## 2. Main Components

1. **Client:** Sends HTTP requests using Postman.
2. **Controller Layer:** Handles REST API requests and validates incoming data.
3. **Service Layer:** Contains banking business logic for deposits, withdrawals, and transfers.
4. **Repository / JDBC Layer:** Executes SQL operations using Spring JDBC and JdbcTemplate.
5. **MySQL Database:** Stores customer, account, transaction, audit, failure, and idempotency records.
6. **Structured Logging:** Records transaction operations, results, execution duration, and error information.

## 3. Transaction Processing

The system supports:

- Deposits
- Withdrawals
- Transfers
- Account locking
- Idempotency handling
- Transaction auditing
- Failed transaction tracking

## 4. Transaction Lifecycle

Every transaction follows a controlled processing sequence.

```mermaid
flowchart TD
    A[Receive Transaction Request] --> B[Validate Request]
    B --> C{Valid Request?}

    C -->|No| D[Return Validation Error]
    C -->|Yes| E[Acquire Idempotency Key Lock]

    E --> F{Duplicate Request?}
    F -->|Yes| G[Return Existing Transaction]
    F -->|No| H[Begin Database Transaction]

    H --> I[Lock Required Account Rows]
    I --> J[Validate Account and Balance]

    J --> K{Transaction Valid?}
    K -->|No| L[Record Failed Transaction]
    L --> M[Rollback Database Transaction]

    K -->|Yes| N[Apply Balance Update]
    N --> O[Save Transaction Record]
    O --> P[Save Audit Record]
    P --> Q[Commit Database Transaction]
    Q --> R[Return Successful Response]

    D --> S[Log Result]
    G --> S
    M --> S
    R --> S
```

### Lifecycle Explanation

1. **Receive:** The controller receives a transaction request.
2. **Validate:** Request fields, transaction amount, and account identifiers are validated.
3. **Idempotency:** The system checks the idempotency key to prevent duplicate transaction processing.
4. **Lock:** Required account rows are locked before balance modifications.
5. **Business Validation:** The system checks account existence and sufficient balance.
6. **Apply:** The account balance is updated if the transaction is valid.
7. **Audit:** A transaction record and corresponding audit record are saved.
8. **Commit:** The database transaction is committed after successful processing.
9. **Failure Handling:** Invalid or unsuccessful transactions are handled through exceptions, rollback, and failed transaction tracking.
10. **Logging:** Transaction outcomes and processing details are recorded using structured logs.

## 5. Concurrency Control Strategy

The system uses **pessimistic locking** with MySQL's `SELECT ... FOR UPDATE`.

When a transaction needs to modify an account balance, the corresponding account row is locked until the database transaction completes.

### Transfer Locking

For transfers involving two accounts, account rows are locked in ascending account ID order.

This consistent locking order helps reduce the risk of deadlocks.

### Benefits

- Prevents simultaneous transactions from incorrectly modifying the same account balance.
- Helps maintain accurate account balances.
- Ensures transaction processing remains consistent under concurrent requests.

### Trade-off

Pessimistic locking can reduce throughput when many transactions compete for the same account rows because some transactions must wait for locks to be released.

## 6. Idempotency Handling

Each transaction request contains a unique idempotency key.

The system uses an idempotency key lock and checks existing transaction records before processing a request.

- If the same key and request are received again, the existing transaction is returned.
- If the same key is reused with different transaction details, the request is rejected.
- This prevents duplicate requests from applying the same balance update more than once.

## 7. Transaction Failure Handling

The system handles transaction failures using custom exceptions and a global exception handler.

Examples include:

- Insufficient balance.
- Account not found.
- Duplicate transaction.
- Invalid transaction request.

Failed transaction attempts are stored in the `failed_transactions` table using a separate database transaction.

Successful transactions are recorded in the transaction and audit tables.

## 8. Performance Testing

The performance testing component executes concurrent deposits using 1, 5, 10, and 20 worker threads against a separate performance database.

The benchmark processes 50,000 transactions per worker configuration.

### Benchmark Results

| Worker Threads | Successful Transactions | Failed Transactions | Execution Time (seconds) | TPS |
|---:|---:|---:|---:|---:|
| 1 | 50,000 | 0 | 352.94 | 141.67 |
| 5 | 50,000 | 0 | 106.62 | 468.94 |
| 10 | 50,000 | 0 | 107.04 | 467.11 |
| 20 | 50,000 | 0 | 112.16 | 445.80 |

Five workers achieved the highest throughput in the measured benchmark. Increasing the worker count beyond five did not improve throughput in this test.

Refer to `performance-report.md` for the detailed benchmark results and analysis.
