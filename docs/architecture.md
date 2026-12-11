# Finora – System Architecture

## 1. Overview

Finora is a full-stack banking transaction application. The React 19/Vite frontend communicates with a Java 21/Spring Boot 3.5.6 REST backend. The backend provides authentication, role-based authorization, request validation, transaction processing, JDBC persistence, customer analytics, and administrative reporting.

The application uses two MySQL databases:

- `banking_db`: customer, account, transaction, audit, failed-attempt, idempotency, and login data.
- `banking_performance_db`: saved benchmark summary rows. The benchmark's actual deposit operations are processed through the normal transaction service and affect dedicated accounts in `banking_db`.

## 2. End-to-End Architecture

```mermaid
flowchart TD
    USER[Customer / Admin]
    FE[React 19 + Vite Frontend]
    SEC[Spring Security]
    JWT[JWT Authentication Filter]
    CTRL[REST Controllers]
    AUTH[Auth Service]
    SVC[Customer / Account Services]
    TX[Transaction Service]
    PORTAL[Customer Portal / Analytics]
    PERFCTRL[Performance Report Controller]
    REPO[JDBC Repositories / JdbcTemplate]
    MAIN[(banking_db)]
    PERF[(banking_performance_db)]
    RUNNER[PerformanceTestRunner]
    LOG[Logback Structured JSON Logs]

    USER --> FE
    FE -->|HTTP REST + JWT| SEC
    SEC --> JWT --> CTRL
    CTRL --> AUTH
    CTRL --> SVC
    CTRL --> TX
    CTRL --> PORTAL
    CTRL --> PERFCTRL
    AUTH --> REPO
    SVC --> REPO
    TX --> REPO
    PORTAL --> REPO
    REPO --> MAIN
    MAIN --> C[customers]
    MAIN --> A[accounts]
    MAIN --> T[transactions]
    MAIN --> AUD[transaction_audit]
    MAIN --> FAIL[failed_transactions]
    MAIN --> LOCK[idempotency_key_locks]
    MAIN --> USERS[app_users]
    PERFCTRL --> RUNNER
    RUNNER --> TX
    PERFCTRL --> PERF
    TX --> LOG
```

The normal backend uses port `8080`. The optional `performance` profile uses port `8082`. The frontend Vite proxy sends `/api/performance` requests to the performance backend and regular `/api` requests to the normal backend.

## 3. Frontend Layer

The frontend is implemented with React and Vite.

### Customer experience
- Login and authenticated customer session.
- Customer-owned account overview.
- Deposit, withdrawal, and transfer forms.
- Transaction PIN setup and verification prompts.
- Account transaction history and failure/rejection history.
- Yearly and monthly spending analytics.

### Administrator experience
- Customer and account management.
- Account and transaction overview.
- Paginated transaction list.
- Transaction and failed-attempt reports.
- Audit information.
- Performance metrics with optional From date / To date filtering.

The frontend calls REST endpoints through the shared API helper. Authorization is enforced by Spring Security; hiding a frontend control is not a substitute for backend authorization.

## 4. Backend Layers

| Layer | Responsibility | Representative classes |
|---|---|---|
| Authentication / security | Login, JWT validation, current user, role restrictions, transaction PIN | `SecurityConfig`, `JwtService`, `JwtAuthenticationFilter`, `AuthController`, `AuthService`, `CurrentUserService` |
| Controllers | HTTP routes and request/response mapping | `CustomerController`, `AccountController`, `TransactionController`, `CustomerPortalController`, `PerformanceReportController` |
| Services | Banking rules and transaction boundaries | `AccountService`, `CustomerService`, `TransactionService`, `FailedTransactionService` |
| Repository / JDBC | SQL statements and row mapping | `AccountRepository`, `CustomerRepository`, `TransactionRepository`, `FailedTransactionRepository`, `CustomerAnalyticsRepository` |
| Performance | Executes worker-count benchmark and persists summaries | `PerformanceTestRunner`, `PerformanceReportController` |
| Error handling | Maps application exceptions to HTTP responses | `GlobalExceptionHandler` and custom exceptions |
| Logging | Application and transaction event logs | SLF4J / Logback with Logstash encoder |

The project uses Spring JDBC and `JdbcTemplate` for the repository SQL; it does not use JPA/Hibernate as its primary persistence layer.

## 5. Authentication and Authorization

1. The user submits credentials to `POST /api/auth/login`.
2. `AuthService` looks up the active application user.
3. The password hash is verified with BCrypt.
4. A JWT is returned with the authenticated identity and role.
5. The frontend sends the JWT on protected requests.
6. `JwtAuthenticationFilter` validates the token and establishes the Spring Security principal.
7. Endpoint rules and method-level security restrict administrative and customer operations.

Roles in the application are `ADMIN` and `CUSTOMER`. Customer-specific endpoints resolve customer identity from the authenticated principal rather than trusting a customer ID chosen by the browser.

## 6. Transaction PIN

Transaction PIN setup is separate from login authentication:

1. The customer requests PIN setup while authenticated.
2. The setup flow verifies the login password.
3. The PIN and confirmation are validated as matching four-digit values.
4. The PIN is hashed using BCrypt and stored in `app_users.transaction_pin_hash`.
5. Deposit, withdrawal, and transfer requests provide the PIN.
6. The backend verifies the PIN before calling the transaction-processing service.

A PIN is never stored in plain text. Do not place real passwords, PINs, JWTs, or signing secrets in source control or application logs.

## 7. Banking Transaction Lifecycle

```mermaid
flowchart TD
    A[Receive authenticated request] --> B[Validate request and transaction PIN]
    B --> C{Valid?}
    C -->|No| D[Return validation / authorization error]
    C -->|Yes| E[Check idempotency key]
    E --> F{Previously processed?}
    F -->|Same request| G[Return existing transaction]
    F -->|Different request| H[Reject conflicting key reuse]
    F -->|New request| I[Begin database transaction]
    I --> J[Lock account row or rows]
    J --> K[Validate account state and available balance]
    K --> L{Business rules pass?}
    L -->|No| M[Record failed / rejected attempt]
    M --> N[Roll back banking operation]
    L -->|Yes| O[Update account balance]
    O --> P[Insert transaction and audit records]
    P --> Q[Commit]
    Q --> R[Return successful response]
```

Deposits, withdrawals, and transfers are processed through `TransactionService`. Related balance updates and transaction/audit inserts use a database transaction. `FailedTransactionService` records a failed/rejected attempt in a separate `REQUIRES_NEW` transaction so the failure record can survive rollback of the original operation.

## 8. Concurrency and Idempotency

### Pessimistic account locking

The transaction service uses row-level locking (`SELECT ... FOR UPDATE`) while processing balance-changing operations. This coordinates concurrent operations against the same account and helps prevent overspending.

### Deterministic transfer lock ordering

For transfers, account rows are locked in ascending account ID order. A consistent order reduces deadlock risk when concurrent transfers involve the same accounts in opposite directions.

### Idempotency

The application coordinates requests using idempotency keys. `idempotency_key_locks` is used for request coordination, and a unique constraint on `transactions.idempotency_key` provides a database safeguard. A retry of the same logical request should not apply a second balance change; reusing a key with different request details is rejected.

## 9. Customer Spending Analytics

`GET /api/customer/analytics?year=2026` returns yearly totals and monthly summaries for the authenticated customer's accounts. The response includes deposits, withdrawals, transfers, transaction counts, and net cash flow.

```text
netCashFlow = totalDeposits - totalWithdrawals
```

Transfers are reported separately and are not included in the net-cash-flow formula.

## 10. Database Design

`database/schema.sql` creates both databases and all tables.

### `banking_db`
- `customers`
- `accounts`
- `transactions`
- `transaction_audit`
- `failed_transactions`
- `idempotency_key_locks`
- `app_users`

### `banking_performance_db`
- `performance_benchmark_results`

`app_users.customer_id` is nullable for administrator users and unique for customer-linked login accounts. `app_users.transaction_pin_hash` stores an optional BCrypt hash. `failed_transactions.transaction_id`, `account_id`, `transaction_type`, and `amount` allow the application to retain context for unsuccessful attempts, including attempts that do not have a transaction row.

## 11. Performance Benchmark and Date Filtering

The optional `performance` profile connects to the main banking database and the separate performance-results database. It runs on port `8082`.

The current `PerformanceTestRunner`:
- Runs 50,000 attempts for each worker configuration: 1, 5, 10, and 20.
- Uses four dedicated active accounts listed in both the runner and `database/seed-data.sql`.
- Intentionally submits a zero-amount request once every 50 attempts.
- Saves one summary row per worker configuration to `banking_performance_db.performance_benchmark_results`.
- Calculates throughput from successful transactions divided by elapsed seconds.

For a run without unexpected errors, the planned outcome per configuration is 49,000 successful and 1,000 intentionally rejected attempts. Actual counts and timings must be read from the saved result rows; planned counts are not measured benchmark results.

### Results API

`GET /api/performance/results` accepts optional `startDate` and `endDate` parameters in `yyyy-MM-dd` format.

- `startDate` includes records from midnight at the start date.
- `endDate` includes the entire selected date. The backend uses an exclusive upper bound at midnight on the following day.
- A start date later than the end date returns HTTP 400.
- Omitting both dates returns all saved result rows.

The Admin Dashboard's Performance Metrics page exposes From date, To date, and Clear dates controls. It reloads results from the API when the selected range changes, so the displayed result cards and charts are based on the filtered rows.

**Safety:** benchmark requests perform real deposits through `TransactionService` and change the balances of the dedicated accounts in `banking_db`. Run only against a disposable/local test database, never production or important customer data.

## 12. Logging and Error Handling

The project uses structured JSON logging. Transaction events may include timestamp, transaction ID when available, account ID, thread, operation, result, duration, and error category. A failure that occurs before a transaction row is created may not have a transaction ID.

Custom exceptions represent application and transaction errors. `GlobalExceptionHandler` maps supported exceptions to HTTP responses. Credentials, PINs, and tokens must not be logged.
