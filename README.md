# Finora – Banking Transaction Processing System

Finora is a full-stack banking transaction application built with React, Java 21, Spring Boot 3.5.6, and MySQL 8. It provides customer and administrator workflows for account management, deposits, withdrawals, transfers, transaction history, audit/failure review, customer analytics, and performance reporting.

The backend uses Spring Security with JWT authentication, BCrypt password and transaction-PIN hashes, JDBC repositories, database transactions, pessimistic account locking, deterministic transfer lock ordering, and idempotency controls.

## Contents

- [Features](#features)
- [Technology stack](#technology-stack)
- [Project structure](#project-structure)
- [Database design](#database-design)
- [Prerequisites](#prerequisites)
- [Database setup](#database-setup)
- [Environment configuration](#environment-configuration)
- [Run the backend](#run-the-backend)
- [Run the frontend](#run-the-frontend)
- [Authentication and transaction PIN](#authentication-and-transaction-pin)
- [Main API endpoints](#main-api-endpoints)
- [Transaction processing](#transaction-processing)
- [Customer analytics](#customer-analytics)
- [Performance monitoring and date filtering](#performance-monitoring-and-date-filtering)
- [Automated tests](#automated-tests)
- [Logging and security](#logging-and-security)
- [Documentation and SQL files](#documentation-and-sql-files)
- [Troubleshooting](#troubleshooting)

## Features

### Customer portal
- JWT-authenticated customer login.
- View accounts belonging to the authenticated customer.
- Deposit, withdraw, and transfer funds.
- Configure and verify a four-digit transaction PIN.
- View transaction history and recorded failed/rejected attempts.
- View yearly and monthly spending analytics.

### Administrator portal
- Manage customer profiles and accounts.
- Review transactions, audit entries, and failed/rejected attempts.
- View reports and transaction summaries.
- View paginated transaction records.
- View performance benchmark results, including optional execution-date filtering.

### Transaction reliability
- Spring-managed database transactions.
- Pessimistic account row locking (`SELECT ... FOR UPDATE`).
- Deterministic account lock ordering for transfers.
- Idempotency-key coordination and a unique database constraint.
- Amount, account status, and available-balance validation.
- Audit records for successful transaction records.
- Separate failure/rejection records retained using a `REQUIRES_NEW` transaction boundary.

## Technology stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, JavaScript, HTML, CSS |
| Frontend tooling | Vite 8, npm |
| Backend | Java 21, Spring Boot 3.5.6 |
| Security | Spring Security, JWT (JJWT 0.12.6), BCrypt |
| Validation | Spring Boot Validation |
| Database | MySQL 8 |
| Data access | Spring JDBC, `JdbcTemplate`, HikariCP |
| Testing | JUnit 5, Mockito, Spring Boot Test |
| Logging | SLF4J, Logback, Logstash Logback Encoder |
| API / database tools | Postman, MySQL Workbench |

## Project structure

```text
bankingtransactionsystem/
├── database/
│   ├── schema.sql
│   ├── seed-data.sql
│   └── performance-queries.sql
├── docs/
│   ├── architecture.md
│   ├── er-diagram.md
│   └── performance-report.md
├── frontend/
│   ├── src/
│   │   ├── AdminDashboard.jsx
│   │   ├── App.jsx
│   │   ├── api.js
│   │   └── styles and assets
│   ├── package.json
│   └── vite.config.js
├── src/
│   ├── main/java/com/banking/bankingtransactionsystem/
│   │   ├── auth/
│   │   ├── config/
│   │   ├── controller/
│   │   ├── exception/
│   │   ├── model/
│   │   ├── performance/
│   │   ├── repository/
│   │   └── service/
│   ├── main/resources/
│   └── test/java/com/banking/bankingtransactionsystem/
├── pom.xml
└── README.md
```

Generated folders such as `target/`, `frontend/node_modules/`, and `frontend/dist/` are build artifacts and are not needed to understand or build the source project.

## Database design

The project uses two databases:

| Database | Purpose |
|---|---|
| `banking_db` | Customers, accounts, transactions, audit entries, failed attempts, idempotency locks, and application users. |
| `banking_performance_db` | Saved benchmark summary rows in `performance_benchmark_results`. |

### Main tables

| Table | Purpose |
|---|---|
| `customers` | Customer profile details. |
| `accounts` | Customer-owned bank accounts and balances. |
| `transactions` | Deposit, withdrawal, and transfer records. |
| `transaction_audit` | Audit actions associated with transaction records. |
| `failed_transactions` | Failed/rejected attempts; transaction ID and account context may be nullable. |
| `idempotency_key_locks` | Coordinates processing for idempotency keys. |
| `app_users` | Login identity, BCrypt password hash, role, optional customer link, active status, and optional transaction-PIN hash. |
| `performance_benchmark_results` | Worker count, attempted/success/failed counts, duration, throughput, and creation timestamp. This table is in the separate performance database. |

`database/schema.sql` is the source of truth for the table definitions and creates both databases and all tables, including `app_users`, the additional failed-transaction context columns, and the performance results table. No separate manual `ALTER TABLE` block is required for a fresh installation using this script.

## Prerequisites

- JDK 21.
- MySQL 8.
- Maven, or the Maven Wrapper included in the project.
- Node.js and npm compatible with the Vite version in `frontend/package.json`.
- MySQL Workbench and Postman are optional.

## Database setup

1. Start MySQL Server.
2. Open MySQL Workbench or another MySQL client.
3. Execute `database/schema.sql`.
4. Execute `database/seed-data.sql` to create sample customers, sample accounts, and the four dedicated performance accounts.
5. Do not use the benchmark accounts for ordinary manual testing if you plan to run the performance benchmark.

The seed script is designed to be re-runnable: it avoids duplicating customer emails and account numbers. It does not create a default administrator login. Create application users through the project's trusted setup process and store BCrypt hashes, never plain-text passwords.

### Important benchmark database behavior

The performance runner sends deposit requests through the normal `TransactionService` using four dedicated active accounts in `banking_db`. These are real database transactions and change those account balances. Only the benchmark summary rows are saved in `banking_performance_db`.

The runner's required benchmark account numbers are maintained in both:
- `src/main/java/com/banking/bankingtransactionsystem/performance/PerformanceTestRunner.java`
- `database/seed-data.sql`

Keep these values synchronized if you change the runner.

## Environment configuration

The local datasource configuration uses MySQL database user `root` and reads the password from `DB_PASSWORD`. JWT signing uses `JWT_SECRET`. SMTP settings are optional and use `MAIL_USERNAME`, `MAIL_APP_PASSWORD`, and `MAIL_FROM`.

| Variable | Purpose |
|---|---|
| `DB_PASSWORD` | MySQL password. |
| `JWT_SECRET` | Strong Base64-encoded JWT signing secret. |
| `MAIL_USERNAME` | Optional SMTP account username. |
| `MAIL_APP_PASSWORD` | Optional SMTP app password. |
| `MAIL_FROM` | Optional sender address; defaults to `no-reply@finora.com`. |

Do not commit real credentials, JWT secrets, email app passwords, or tokens.

### Windows Command Prompt

```cmd
set DB_PASSWORD=your_mysql_password
set JWT_SECRET=your_base64_encoded_secret
```

### Windows PowerShell

```powershell
$env:DB_PASSWORD="your_mysql_password"
$env:JWT_SECRET="your_base64_encoded_secret"
```

### macOS / Linux

```bash
export DB_PASSWORD='your_mysql_password'
export JWT_SECRET='your_base64_encoded_secret'
```

## Run the backend

Open a terminal in the project root (the folder containing `pom.xml`).

Run the normal application:

```bash
mvn spring-boot:run
```

On Windows, use the wrapper:

```cmd
.\mvnw.cmd spring-boot:run
```

The normal backend listens on `http://localhost:8080`.

Compile and run tests:

```bash
mvn clean test
```

or on Windows:

```cmd
.\mvnw.cmd clean test
```

## Run the frontend

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite, normally `http://localhost:5173`. The frontend's Vite proxy sends normal `/api` requests to the backend on port `8080`. Performance API requests under `/api/performance` are proxied to port `8082`.

## Authentication and transaction PIN

- `POST /api/auth/login` authenticates the user and returns JWT-based session information.
- Application roles are `ADMIN` and `CUSTOMER`.
- Customer routes use the authenticated principal to identify the customer; clients should not choose another customer's identity by supplying an arbitrary customer ID.
- Customer transaction PIN setup verifies the login password and stores a BCrypt hash in `app_users.transaction_pin_hash`.
- Deposit, withdrawal, and transfer requests require the configured transaction PIN.
- Passwords and PINs must never be stored or logged in plain text.

## Main API endpoints

The routes below are based on the controller mappings in the project. Access is additionally controlled by `SecurityConfig`.

| Area | Method | Endpoint | Purpose |
|---|---|---|---|
| Authentication | POST | `/api/auth/login` | Login and obtain JWT. |
| Transaction PIN | POST | `/api/auth/transaction-pin/setup` | Configure customer PIN. |
| Transaction PIN | GET | `/api/auth/transaction-pin/status` | Check PIN setup status. |
| Customers | POST | `/api/customers` | Create customer. |
| Customers | GET | `/api/customers` | List customers (subject to authorization). |
| Customers | GET | `/api/customers/{id}` | Retrieve customer by ID. |
| Accounts | POST | `/api/accounts` | Create account. |
| Accounts | GET | `/api/accounts` | List accounts. |
| Accounts | GET | `/api/accounts/customer/{customerId}` | List accounts for customer workflow. |
| Customer portal | GET | `/api/customer/accounts` | Current customer's accounts. |
| Customer portal | GET | `/api/customer/recipient` | Recipient lookup used by customer transfer flow. |
| Customer portal | GET | `/api/customer/accounts/{accountId}/transactions` | Account transaction history. |
| Customer portal | GET | `/api/customer/analytics?year=2026` | Yearly/monthly customer analytics. |
| Transactions | POST | `/api/transactions/deposit` | Deposit funds. |
| Transactions | POST | `/api/transactions/withdraw` | Withdraw funds. |
| Transactions | POST | `/api/transactions/transfer` | Transfer funds. |
| Transactions | GET | `/api/transactions` | Transaction list. |
| Transactions | GET | `/api/transactions/paged?page=0&size=10` | Paginated transaction list. |
| Transactions | GET | `/api/transactions/account/{accountId}` | Account transaction list. |
| Transactions | GET | `/api/transactions/account/{accountId}/paged` | Paginated account transaction list. |
| Transactions | GET | `/api/transactions/search` | Search using supported filters. |
| Transactions | GET | `/api/transactions/verify-recipient` | Verify transfer recipient. |
| Audit | GET | `/api/audit` | List audit records. |
| Audit | GET | `/api/audit/transaction/{transactionId}` | Audit records for a transaction. |
| Failed attempts | GET | `/api/failed-transactions` | List failed/rejected attempts. |
| Failed attempts | GET | `/api/failed-transactions/transaction/{transactionId}` | Failed attempts associated with transaction ID. |
| Admin | GET | `/api/admin/users` | List application users. |
| Admin | POST | `/api/admin/users` | Create customer login user. |
| Health | GET | `/api/health/db` | Check database connectivity. |
| Performance | GET | `/api/performance/results` | Read saved benchmark results; performance profile only. |
| Performance | POST | `/api/performance/run` | Start benchmark asynchronously; performance profile only. |
| Performance | GET | `/api/performance/status` | Read current process benchmark status; performance profile only. |

### Transaction search filters

`GET /api/transactions/search` supports optional `transactionType`, `status`, `startDate`, and `endDate` parameters. Refer to `TransactionController` for exact accepted date/time formats and repository behavior.

## Transaction processing

A typical transaction follows this sequence:

1. Authenticate the request and verify the customer transaction PIN.
2. Validate the amount and account details.
3. Check the idempotency key to detect a retry or conflicting reuse.
4. Start the database transaction.
5. Lock the required account row(s).
6. Validate account state and available balance.
7. Update balances and insert transaction/audit records.
8. Commit the operation.
9. If an operation is rejected, record failure context separately where the failure path supports it.

For transfers, account rows are locked in ascending account ID order to reduce deadlock risk. The `failed_transactions` write uses `REQUIRES_NEW`, allowing a failure record to survive rollback of the original banking operation.

## Customer analytics

The customer analytics endpoint is:

```http
GET /api/customer/analytics?year=2026
```

It returns yearly totals and monthly summaries for deposits, withdrawals, transfers, and transaction counts for the authenticated customer. Net cash flow is calculated as:

```text
Net cash flow = total deposits - total withdrawals
```

Transfers are reported separately and are not included in that formula.

## Performance monitoring and date filtering

The optional `performance` Spring profile runs on port `8082` and uses a separate `performanceJdbcTemplate` connected to `banking_performance_db`.

### Performance results date filter

The endpoint accepts optional ISO date parameters:

```http
GET /api/performance/results
GET /api/performance/results?startDate=2026-12-01
GET /api/performance/results?endDate=2026-12-11
GET /api/performance/results?startDate=2026-12-01&endDate=2026-12-11
```

- `startDate` is inclusive from midnight at the start date.
- `endDate` is inclusive for the entire selected day. The backend implements this as an exclusive upper bound at midnight on the following day.
- If both dates are supplied and `startDate` is after `endDate`, the API returns HTTP 400.
- If neither date is supplied, all saved benchmark rows are returned.
- The query orders results by `created_at` descending and worker count ascending.

The Admin Dashboard's Performance Metrics page provides **From date**, **To date**, and **Clear dates** controls. The selected range is sent to the API, so the result set and derived cards/charts are based on the filtered rows.

### Run the performance backend

On Windows:

```cmd
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=performance"
```

With Maven installed:

```bash
mvn spring-boot:run -Dspring-boot.run.profiles=performance
```

The frontend proxy expects the performance backend on port `8082`. The regular banking backend runs separately on port `8080`.

### Current benchmark workload

The current `PerformanceTestRunner` source defines:
- 50,000 attempts per worker configuration.
- Worker configurations: 1, 5, 10, and 20.
- Four dedicated active benchmark accounts.
- One intentionally invalid zero-amount request in every 50 attempts.
- Successful throughput calculated as successful operations divided by elapsed seconds.
- One saved summary row per worker configuration.

For a completed configuration with no unexpected errors, the expected planned counts are 49,000 successful requests and 1,000 intentionally rejected requests. Actual results must be read from the saved database rows; do not report expected values as measured results.

**Benchmark safety:** the runner performs real deposit requests through `TransactionService` and changes balances in the dedicated accounts in `banking_db`. Run it only against a disposable/local test database. Do not run it against production or important customer accounts. `POST /api/performance/run` starts work; use `GET /api/performance/results` to inspect saved rows without starting another run.

## Automated tests

The current test source tree contains:

- `AccountRepositoryLockingTest`
- `AccountServiceTest`
- `BankingtransactionsystemApplicationTests`
- `FailedTransactionServiceTest`
- `PerformanceReportControllerTest`
- `TransactionConcurrencyTest`
- `TransactionIdempotencyTest`
- `TransactionInsufficientBalanceTest`

Run the full test suite:

```bash
mvn test
```

On Windows:

```cmd
.\mvnw.cmd test
```

Run a single test class:

```cmd
.\mvnw.cmd "-Dtest=FailedTransactionServiceTest" test
```

The tests cover repository locking, account-service validation, performance-results date filtering, failed-attempt recording validation, transaction concurrency, idempotency, and insufficient-balance behavior. Test presence does not imply that tests have passed on every machine; execute them in the local environment and review the Maven test summary.

## Logging and security

The project uses Logback with structured JSON logging. Transaction events may include timestamp, transaction ID when available, account ID, thread, operation, result, duration, and error category. A rejected request may not have a transaction ID if a transaction row was never inserted.

- Keep `DB_PASSWORD`, `JWT_SECRET`, SMTP credentials, and tokens out of source control.
- Never log passwords, transaction PINs, JWTs, or database secrets.
- Use BCrypt hashes for login passwords and transaction PINs.
- Review endpoint authorization before exposing the application publicly.
- Use HTTPS and production-grade secret management before deployment.

## Documentation and SQL files

| File | Purpose |
|---|---|
| `docs/architecture.md` | End-to-end architecture and transaction flow. |
| `docs/er-diagram.md` | Main and performance database entity diagrams. |
| `docs/performance-report.md` | Current benchmark configuration, date-filter behavior, and reporting guidance. |
| `database/schema.sql` | Creates both databases and all tables/constraints. |
| `database/seed-data.sql` | Sample customer/account records and dedicated benchmark accounts. |
| `database/performance-queries.sql` | SQL reporting and date-filter examples. |

