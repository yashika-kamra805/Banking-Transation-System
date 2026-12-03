# Finora – Banking Transaction Processing System: Architecture

## 1. System Architecture

```mermaid
flowchart TD
    A[React / Postman Client] --> B[Spring Boot Application]
    B --> C[Security and JWT Filter]
    C --> D[REST Controllers]

    D --> E[Customer Controller]
    D --> F[Account Controller]
    D --> G[Transaction Controller]
    D --> H[Health Controller]
    D --> I[Performance Report Controller]

    E --> J[Service Layer]
    F --> J
    G --> J
    H --> K[Database Health Check]
    I --> L[Performance Results Repository]

    J --> M[Repository / JDBC Layer]
    M --> N[(MySQL: banking_db)]

    N --> O[Customers]
    N --> P[Accounts]
    N --> Q[Transactions]
    N --> R[Transaction Audit]
    N --> S[Failed Transactions]
    N --> T[Idempotency Key Locks]

    J --> U[Structured JSON Logging]
    V[Performance Test Runner] --> J
    V --> W[(MySQL: banking_performance_db)]
    L --> W
```

The main application stores customer, account, transaction, audit, failure, and idempotency data in `banking_db`. Performance result records are stored in `banking_performance_db`. The benchmark workload uses the transaction-processing datasource configured by the performance runner; in the measured run documented in this project, transaction deposits were applied to the main `banking_db`.

## 2. Main Components

1. **Client Layer:** The React/Vite frontend and Postman send HTTP requests to the backend.
2. **Security Layer:** Spring Security and the JWT filter authenticate requests and apply role-based access rules.
3. **Controller Layer:** REST controllers receive requests, validate input, and delegate work to the service layer.
4. **Service Layer:** Contains the banking business logic for deposits, withdrawals, transfers, idempotency, and failure handling.
5. **Repository / JDBC Layer:** Uses Spring JDBC and `JdbcTemplate` to execute database operations.
6. **Main MySQL Database (`banking_db`):** Stores customer, account, transaction, audit, failure, and idempotency-lock records.
7. **Performance Reporting:** The performance test runner executes the configured workload, while performance result records are persisted separately in `banking_performance_db` and exposed through the performance reporting API.
8. **Structured Logging:** Logback with a Logstash encoder emits JSON logs containing transaction-processing details such as timestamp, operation, account, thread, result, duration, and error category.

## 3. Transaction Processing

The system supports:

- Deposits
- Withdrawals
- Transfers
- Account-row locking
- Idempotency handling
- Transaction auditing
- Failed transaction tracking
- Structured transaction logging

Successful balance updates, transaction records, and audit records are handled within the database transaction. Failed attempts are recorded through the failure-recording service using a separate transaction (`REQUIRES_NEW`), allowing the failure record to persist when the original transaction rolls back.

## 4. Transaction Lifecycle

```mermaid
flowchart TD
    A[Receive Transaction Request] --> B[Validate Request]
    B --> C{Request Valid?}

    C -->|No| D[Return Validation Error]
    C -->|Yes| E[Acquire Idempotency Key Lock]

    E --> F{Previously Processed Key?}
    F -->|Yes, matching request| G[Return Existing Transaction]
    F -->|Yes, different request details| H[Reject Key Reuse]
    F -->|No| I[Begin Database Transaction]

    I --> J[Lock Required Account Rows]
    J --> K[Validate Account and Balance]
    K --> L{Business Rules Satisfied?}

    L -->|No| M[Record Failure in Separate Transaction]
    M --> N[Roll Back Original Transaction]
    L -->|Yes| O[Apply Balance Update]
    O --> P[Save Transaction Record]
    P --> Q[Save Audit Record]
    Q --> R[Commit Database Transaction]
    R --> S[Return Successful Response]

    D --> T[Write Structured Log]
    G --> T
    H --> T
    N --> T
    S --> T
```

### Lifecycle Explanation

1. **Receive:** The controller receives a transaction request.
2. **Validate:** Request fields, amount, and account identifiers are validated.
3. **Idempotency:** The service uses the idempotency key to prevent a repeated request from applying the same operation twice. Reuse of a key with different transaction details is rejected.
4. **Lock:** The required account rows are locked before balance changes are made.
5. **Business Validation:** The service checks account validity and, for withdrawals and transfers, sufficient available balance.
6. **Apply:** If the business rules pass, the account balance is updated.
7. **Persist:** The transaction record and its audit record are saved.
8. **Commit:** The database transaction commits the successful balance and record changes together.
9. **Failure Handling:** A business-rule failure is recorded in `failed_transactions` through a separate transaction, while the original transaction is rolled back.
10. **Logging:** The application writes structured JSON logs for transaction outcomes and processing details.

## 5. Concurrency Control Strategy

The system uses **pessimistic locking** with MySQL's `SELECT ... FOR UPDATE`.

When a transaction needs to modify an account balance, the corresponding account row is locked until the database transaction completes. This prevents two concurrent operations from reading the same available balance and both spending it.

### Transfer Locking

For transfers involving two accounts, account rows are locked in ascending account ID order. Using a consistent lock order helps reduce the risk of deadlocks when concurrent transfers involve the same pair of accounts in opposite directions.

### Benefits

- Prevents conflicting concurrent updates to the same account balance.
- Helps maintain accurate balances and prevents an account balance from becoming negative.
- Keeps balance changes consistent with the corresponding transaction records.

### Trade-off

Pessimistic locking can reduce throughput when many transactions compete for the same account rows because some transactions must wait for locks to be released.

## 6. Idempotency Handling

Transaction requests include a unique idempotency key. The system uses an idempotency-key lock and checks for an existing transaction associated with that key before applying a new operation.

- If the same key and matching request are received again, the existing transaction is returned.
- If the same key is reused with different transaction details, the request is rejected.
- A repeated request does not apply a second balance update.

The database uniqueness constraint on the idempotency key provides an additional integrity safeguard.

## 7. Transaction Failure Handling

The system handles transaction failures using custom exceptions and a global exception handler.

Examples include:

- Insufficient account balance.
- Account not found.
- Duplicate or reused idempotency key.
- Invalid transaction request.

Failed transaction attempts are stored in the `failed_transactions` table by the failure-recording service using `Propagation.REQUIRES_NEW`. This separate transaction allows a failure record to survive rollback of the original transaction.

The `transaction_id` can be `NULL` when the failure occurs before a transaction row is created. The failure record stores the error message, outcome (such as `FAILED` or `REJECTED`), and attempt timestamp.

Successful transactions are recorded in the `transactions` and `transaction_audit` tables.

## 8. Structured Logging

The application uses Logback with `LogstashEncoder` to write structured JSON logs.

The logs include fields such as:

- Timestamp
- Transaction ID, when a transaction record exists
- Account ID
- Thread name
- Operation
- Result (`SUCCESS`, `FAILED`, or `REJECTED`)
- Processing duration
- Error category for unsuccessful operations

For a rejected operation that fails before a transaction record is created, a transaction ID may not be available. The error category and account/operation context are still logged. Sensitive information such as passwords, JWT signing secrets, and authentication tokens must not be logged.

## 9. Performance Testing

The performance test runner measures transaction processing with 1, 5, 10, and 20 worker threads. Each recorded configuration processed 50,000 transactions. Performance result records are stored in `banking_performance_db` and are available through the performance reporting API.

The results below are the previously recorded benchmark results; this architecture document does not trigger or require another benchmark run.

### Benchmark Results

| Worker Threads | Total Transactions | Successful Transactions | Failed Transactions | Execution Time (seconds) | TPS |
|---:|---:|---:|---:|---:|---:|
| 1 | 50,000 | 50,000 | 0 | 352.94 | 141.67 |
| 5 | 50,000 | 50,000 | 0 | 106.62 | 468.94 |
| 10 | 50,000 | 50,000 | 0 | 107.04 | 467.11 |
| 20 | 50,000 | 50,000 | 0 | 112.16 | 445.80 |

Five workers achieved the highest throughput in the measured benchmark. Increasing the worker count beyond five did not improve throughput in this test, indicating that additional concurrency did not provide a benefit under the measured workload.

Refer to `performance-report.md` for the detailed benchmark results and analysis.
