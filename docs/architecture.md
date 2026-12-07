# Finora – Banking Transaction Processing System: Architecture

## 1. Overview

Finora is a full-stack banking transaction application. The React/Vite frontend communicates with a Java 21 / Spring Boot 3.5.6 REST API. The backend applies authentication, authorization, validation, transaction-processing rules, and JDBC persistence to MySQL.

The application uses two logical data areas:

- `banking_db`: customer, account, transaction, audit, failure, idempotency, and login data.
- `banking_performance_db`: benchmark result summaries. The performance runner's simulated deposits are processed through the main transaction service and therefore affect the dedicated benchmark accounts in `banking_db`.

## 2. End-to-End Architecture

```mermaid
flowchart TD
    U[Customer / Admin] --> FE[React + Vite Frontend]
    FE -->|REST / JSON + JWT| SEC[Spring Security]
    SEC --> JWT[JWT Authentication Filter]
    JWT --> CTRL[REST Controllers]
    CTRL --> AUTH[Auth Service]
    CTRL --> CUST[Customer / Account Services]
    CTRL --> TX[Transaction Service]
    CTRL --> PORTAL[Customer Portal / Analytics]
    CTRL --> PERFCTRL[Performance Report Controller]
    AUTH --> AUTHDB[(banking_db: app_users)]
    CUST --> JDBC[JdbcTemplate / Repository Layer]
    TX --> JDBC
    PORTAL --> JDBC
    JDBC --> MAINDB[(banking_db)]
    MAINDB --> C[customers]
    MAINDB --> A[accounts]
    MAINDB --> T[transactions]
    MAINDB --> AUD[transaction_audit]
    MAINDB --> FAIL[failed_transactions]
    MAINDB --> LOCK[idempotency_key_locks]
    PERFCTRL --> RUNNER[PerformanceTestRunner]
    RUNNER --> TX
    PERFCTRL --> PERFDB[(banking_performance_db)]
    TX --> LOG[Structured JSON Logging]
```

## 3. Frontend Layer

The frontend is implemented with React and Vite. It provides separate role-oriented experiences:

### Customer experience

- Customer login.
- Account overview and balances.
- Deposit, withdrawal, and transfer forms.
- Transaction PIN setup and PIN entry for transaction operations.
- Transaction history, including successful and recorded unsuccessful attempts.
- Spending Analytics, including yearly totals and monthly deposits, withdrawals, transfers, transaction counts, and net cash flow.

### Admin experience

- Customer and account management.
- Account balance overview.
- Banking reports and failed-transaction summaries.
- Performance report view using the performance reporting API.

The frontend calls backend REST endpoints. `apiFetch` attaches the current JWT/session information used by the application. Authorization is enforced by the backend; hiding a frontend control is not a substitute for backend authorization.

## 4. Backend Layers

| Layer | Responsibility | Representative classes |
|---|---|---|
| Security / authentication | Login, JWT creation and validation, current-user identity, role restrictions, PIN setup and verification | `SecurityConfig`, `JwtService`, `JwtAuthenticationFilter`, `AuthController`, `AuthService`, `CurrentUserService` |
| Controllers | HTTP routes, request/response handling | `TransactionController`, `CustomerPortalController`, `AccountController`, `AdminController`, `PerformanceReportController` |
| Services | Banking business rules and transaction boundaries | `TransactionService`, `AccountService`, `CustomerService`, `FailedTransactionService` |
| Repository / JDBC | SQL execution and row mapping | `TransactionRepository`, `AccountRepository`, `FailedTransactionRepository`, `CustomerAnalyticsRepository`, `AppUserRepository` |
| Exception handling | Consistent API errors and business exceptions | `GlobalExceptionHandler` and custom exception classes |
| Logging | Structured application and transaction events | SLF4J / Logback with Logstash encoder |

The application uses Spring JDBC / `JdbcTemplate` rather than an ORM for the repository SQL shown in this project.

## 5. Authentication and Authorization Flow

```mermaid
sequenceDiagram
    participant UI as React Frontend
    participant AC as AuthController
    participant AS as AuthService
    participant DB as app_users (banking_db)
    UI->>AC: POST /api/auth/login
    AC->>AS: Authenticate credentials
    AS->>DB: Find active user by username
    DB-->>AS: User and BCrypt password hash
    AS-->>AC: Authenticated user / role
    AC-->>UI: JWT and user information
    UI->>AC: Subsequent API request with Bearer JWT
    AC->>AS: JWT filter validates token
```

- Password hashes are stored in `app_users.password_hash` using BCrypt.
- JWT authentication identifies the logged-in user and role.
- The application distinguishes `ADMIN` and `CUSTOMER` access.
- Customer endpoints obtain the current customer identity from the authenticated principal rather than trusting a customer ID supplied by the browser.

## 6. Transaction PIN Flow

Customer transaction PIN setup is separate from login authentication:

1. A logged-in customer requests PIN setup.
2. The setup request verifies the customer's login password.
3. The PIN and confirmation are checked; the PIN must contain four digits and both entries must match.
4. The PIN is hashed with BCrypt and stored in `app_users.transaction_pin_hash`.
5. The status endpoint reports whether a PIN has been configured.
6. Transaction requests provide the PIN; the backend verifies it before processing the banking operation.

The PIN is not stored as plain text. Never place real passwords, PINs, JWTs, or signing secrets in source control or application logs.

## 7. Banking Transaction Lifecycle

```mermaid
flowchart TD
    A[Receive authenticated request] --> B[Validate request and transaction PIN]
    B --> C{Valid?}
    C -->|No| D[Return validation / authorization error]
    C -->|Yes| E[Check idempotency key]
    E --> F{Previously processed?}
    F -->|Same request| G[Return existing transaction]
    F -->|Different request| H[Reject duplicate-key reuse]
    F -->|New request| I[Begin database transaction]
    I --> J[Lock required account row(s)]
    J --> K[Validate account state and available balance]
    K --> L{Business rules pass?}
    L -->|No| M[Record failed / rejected attempt]
    M --> N[Roll back banking transaction]
    L -->|Yes| O[Update account balance(s)]
    O --> P[Insert transaction and audit records]
    P --> Q[Commit]
    Q --> R[Return successful response]
```

The supported transaction operations are deposits, withdrawals, and transfers. Successful balance updates and their transaction/audit records are performed in the database transaction. The failure-recording service uses a separate transaction boundary (`REQUIRES_NEW`) so a failure record can be retained when the original banking operation rolls back.

## 8. Concurrency and Idempotency

### Pessimistic account locking

The transaction service uses `SELECT ... FOR UPDATE` to lock account rows while a balance-changing operation is processed. This serializes conflicting updates to the same account and helps prevent overspending.

For transfers, account rows are locked in ascending account ID order. A consistent order reduces deadlock risk when concurrent transfers involve the same accounts in opposite directions.

### Idempotency

A request idempotency key is checked before applying a new operation. The system uses `idempotency_key_locks` for coordination and a unique constraint on `transactions.idempotency_key` as a database safeguard. A repeated matching request should not apply a second balance update; reuse of a key with different request details is rejected.

## 9. Customer Spending Analytics

`CustomerPortalController` exposes the yearly analytics endpoint:

```http
GET /api/customer/analytics?year=2026
```

`CustomerAnalyticsRepository` groups successful transactions by month for the authenticated customer's accounts. It returns monthly deposits, withdrawals, transfers, and transaction count. The controller also provides yearly totals and calculates:

`netCashFlow = totalDeposits - totalWithdrawals`

Transfers are reported separately and are not included in this net-cash-flow formula. In the current repository query, deposits are associated with the destination account; withdrawals and transfers are associated with the source account.

## 10. Database Design

`database/schema.sql` creates the main banking tables and the separate performance results database/table. The main schema includes:

- `customers`
- `accounts`
- `transactions`
- `transaction_audit`
- `failed_transactions`
- `idempotency_key_locks`
- `app_users`

`app_users.customer_id` is nullable for administrative users and unique for customer-linked login accounts. `app_users.transaction_pin_hash` stores the optional BCrypt hash for a customer's transaction PIN.

The performance profile defines a main datasource and a separate `performanceJdbcTemplate`. The runner sends actual one-rupee deposit operations through `TransactionService` against the dedicated benchmark accounts in `banking_db`; result summaries are inserted into `banking_performance_db.performance_benchmark_results`.

## 11. Structured Logging and Error Handling

The project uses structured JSON logging. Transaction events can include timestamp, transaction ID when available, account ID, thread, operation, result, duration, and error category. A failed request that occurs before a transaction row is created may not have a transaction ID.

Custom exceptions cover conditions such as insufficient balance, missing accounts, invalid requests, and duplicate transaction requests. `GlobalExceptionHandler` maps application exceptions to HTTP responses. Credentials and secrets must not be logged.

## 12. Performance Benchmark Summary

The performance runner is enabled under the `performance` Spring profile. It executes 50,000 one-rupee deposits for each worker configuration: 1, 5, 10, and 20 workers. It uses four dedicated benchmark account numbers defined in `database/seed-data.sql` and saves summary rows in `banking_performance_db`.

Previously recorded results (not a new run):

| Workers | Transactions | Success | Failed | Duration (s) | TPS |
|---:|---:|---:|---:|---:|---:|
| 1 | 50,000 | 50,000 | 0 | 352.9441 | 141.67 |
| 5 | 50,000 | 50,000 | 0 | 106.6242 | 468.94 |
| 10 | 50,000 | 50,000 | 0 | 107.0408 | 467.11 |
| 20 | 50,000 | 50,000 | 0 | 112.1569 | 445.80 |

Five workers had the highest measured throughput in this recorded environment. The benchmark changes the balances in the dedicated benchmark accounts in the main database. Do not run it against production or important account data. See [`performance-report.md`](performance-report.md) for the full report and caveats.
