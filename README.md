# Finora – Full-Stack Banking Transaction Processing System

Finora is a full-stack banking transaction processing application built with **React, Java, Spring Boot, and MySQL**. It provides separate customer and administrator experiences for managing banking accounts, processing transactions, reviewing transaction activity, and monitoring application performance.

The backend focuses on transaction correctness and reliability through database transactions, pessimistic account locking, idempotency handling, validation, audit records, and failure tracking. The customer portal also includes transaction-PIN verification and yearly spending analytics.

---

## Contents

- [Features](#features)
- [Technology Stack](#technology-stack)
- [Application Architecture](#application-architecture)
- [Project Structure](#project-structure)
- [Database Design](#database-design)
- [Prerequisites](#prerequisites)
- [Database Setup](#database-setup)
- [Environment Configuration](#environment-configuration)
- [Run the Backend](#run-the-backend)
- [Run the Frontend](#run-the-frontend)
- [Authentication and Authorization](#authentication-and-authorization)
- [Customer Transaction PIN](#customer-transaction-pin)
- [Customer Spending Analytics](#customer-spending-analytics)
- [REST API Reference](#rest-api-reference)
- [Transaction Processing and Reliability](#transaction-processing-and-reliability)
- [Admin Dashboard and Reports](#admin-dashboard-and-reports)
- [Automated Testing](#automated-testing)
- [Performance Benchmark](#performance-benchmark)
- [Logging](#logging)
- [Documentation and SQL Reports](#documentation-and-sql-reports)
- [Troubleshooting](#troubleshooting)
- [Security Notes](#security-notes)
- [Future Improvements](#future-improvements)

---

## Features

### Customer Portal

- Secure login using username and password.
- JWT-based authenticated customer session.
- View only the accounts associated with the authenticated customer.
- View account transaction history.
- Deposit money into an account.
- Withdraw money from an account.
- Transfer money between accounts.
- Set up a personal four-digit transaction PIN after confirming the login password.
- Verify the transaction PIN before deposit, withdrawal, and transfer operations.
- View successful, failed, and rejected transaction attempts in the customer history.
- View failure reasons and transaction details where available.
- Spending Analytics dashboard with yearly selection.
- Yearly totals for deposits, withdrawals, and transfers.
- Net cash-flow calculation and monthly transaction summaries.

### Administrator Dashboard

- Admin login and role-based access.
- Dashboard overview and banking data summaries.
- Register and view customers.
- Create and view bank accounts.
- View account balances, with the dashboard overview limited to the top 10 accounts.
- Review transaction and audit information.
- Review failed and rejected transaction records.
- View banking reports, including transaction activity and daily totals.
- View failed transaction summaries grouped by reason.
- Manage application users and create customer login accounts.
- View saved performance benchmark results when the performance profile is enabled.

### Transaction Processing and Reliability

- Deposit, withdrawal, and account-to-account transfer operations.
- Spring-managed database transaction boundaries.
- Pessimistic account row locking using `SELECT ... FOR UPDATE`.
- Deterministic account-lock ordering during transfers.
- Idempotency-key handling to prevent duplicate processing of the same logical request.
- Positive amount and account validation.
- Insufficient-balance checks and non-negative balance protection.
- Transaction audit records.
- Separate failed/rejected transaction tracking.
- Centralized exception handling.
- Structured JSON application logging.

### Performance and Quality

- Optional performance Spring profile.
- Benchmark configurations for 1, 5, 10, and 20 worker threads.
- 50,000 simulated deposit transactions per worker configuration in the recorded benchmark.
- Throughput (transactions per second), duration, success, and failure reporting.
- Automated tests for concurrency, idempotency, and insufficient balance.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, JavaScript, HTML, CSS |
| Frontend tooling | Vite 8, npm |
| Backend | Java 21, Spring Boot 3.5.6, Spring Web |
| Security | Spring Security, JWT (JJWT 0.12.6), BCrypt password encoder |
| Validation | Spring Boot Starter Validation |
| Database | MySQL 8 |
| Database access | JDBC, Spring `JdbcTemplate`, HikariCP |
| Build tools | Maven, npm |
| Testing | JUnit 5, Spring Boot Test |
| Logging | SLF4J, Logback, Logstash Logback Encoder |
| API testing | Postman |
| Database tool | MySQL Workbench |

---

## Application Architecture

```text
                 CUSTOMER / ADMIN BROWSER
                           |
                           v
                 REACT + VITE FRONTEND
                 - Login and dashboards
                 - Customer transactions
                 - Transaction PIN UI
                 - Spending analytics
                 - Admin reports
                           |
                       HTTP / REST
                           |
                           v
                 SPRING BOOT APPLICATION
                 - REST Controllers
                 - JWT Authentication Filter
                 - Role-based Authorization
                 - Request Validation
                 - Services and Business Rules
                 - Transaction Management
                 - JDBC Repositories
                           |
                           v
                       MYSQL 8
                 - customers
                 - accounts
                 - transactions
                 - transaction_audit
                 - failed_transactions
                 - idempotency_key_locks
                 - app_users

        Optional performance profile (port 8082)
                           |
                           v
                 Performance result storage
                 banking_performance_db
```

The normal backend profile uses port `8080`. The frontend Vite development server proxies normal `/api` requests to `http://localhost:8080`. Requests under `/api/performance` are configured to use the optional performance backend on port `8082`.

---

## Project Structure

```text
bankingtransactionsystem/
|
|-- database/
|   |-- schema.sql
|   |-- seed-data.sql
|   `-- performance-queries.sql
|
|-- docs/
|   |-- architecture.md
|   |-- er-diagram.md
|   `-- performance-report.md
|
|-- frontend/
|   |-- public/
|   |-- src/
|   |   |-- assets/
|   |   |-- AdminDashboard.jsx
|   |   |-- App.jsx
|   |   |-- api.js
|   |   |-- App.css
|   |   |-- index.css
|   |   `-- main.jsx
|   |-- package.json
|   |-- package-lock.json
|   `-- vite.config.js
|
|-- src/
|   |-- main/java/com/banking/bankingtransactionsystem/
|   |   |-- auth/
|   |   |-- config/
|   |   |-- controller/
|   |   |-- exception/
|   |   |-- model/
|   |   |-- performance/
|   |   |-- repository/
|   |   |-- service/
|   |   |-- Account.java
|   |   |-- DatabaseController.java
|   |   `-- BankingtransactionsystemApplication.java
|   `-- test/
|       |-- java/
|       `-- resources/
|
|-- pom.xml
`-- README.md
```

Generated folders such as `target/`, `frontend/node_modules/`, and `frontend/dist/` are build artifacts and are not required in source control.

---

## Database Design

The main application database is named `banking_db`.

| Table | Purpose |
|---|---|
| `customers` | Stores customer profile information. |
| `accounts` | Stores account numbers, account types, balances, and account status. |
| `transactions` | Stores deposit, withdrawal, and transfer transaction records. |
| `transaction_audit` | Stores audit actions associated with successful transaction records. |
| `failed_transactions` | Stores failed and rejected attempts, including attempts that may not have a transaction ID. |
| `idempotency_key_locks` | Coordinates processing for idempotency keys. |
| `app_users` | Stores login identity, BCrypt password hash, role, customer association, active status, and transaction PIN hash. |

### Important schema setup note

The checked-in `database/schema.sql` creates the banking tables. The authentication code also requires an `app_users` table, and the current Java failure-tracking code uses `account_id`, `transaction_type`, and `amount` in `failed_transactions`. These authentication/failure-tracking additions are not all present in the base `schema.sql` file in this project archive. Apply the additional SQL below after running `database/schema.sql` on a fresh database.

```sql
USE banking_db;

CREATE TABLE IF NOT EXISTS app_users (
    user_id BIGINT NOT NULL AUTO_INCREMENT,
    username VARCHAR(100) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL,
    customer_id BIGINT DEFAULT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    transaction_pin_hash VARCHAR(255) DEFAULT NULL,
    PRIMARY KEY (user_id),
    UNIQUE KEY uk_app_users_username (username),
    UNIQUE KEY uk_app_users_customer (customer_id),
    CONSTRAINT fk_app_users_customer
        FOREIGN KEY (customer_id) REFERENCES customers(customer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE failed_transactions
    ADD COLUMN account_id BIGINT NULL,
    ADD COLUMN transaction_type VARCHAR(20) NULL,
    ADD COLUMN amount DECIMAL(15,2) NULL;
```

If these columns or the `transaction_pin_hash` field already exist in your database, do not run the corresponding `ALTER TABLE` again. Check the table structure first to avoid duplicate-column errors. The `app_users` creation statement is safe to rerun because it uses `CREATE TABLE IF NOT EXISTS`.

The `app_users.password_hash` and `app_users.transaction_pin_hash` fields must contain BCrypt hashes, not plain-text values. The repository does not provide a universal default administrator password. Create an initial administrator user using a BCrypt hash and a trusted local setup process.

### Database setup

1. Install and start MySQL 8.
2. Open MySQL Workbench or another MySQL client.
3. Execute `database/schema.sql`.
4. Execute the additional `app_users` and `failed_transactions` SQL shown above, after checking whether the columns already exist.
5. Execute `database/seed-data.sql` if you want the supplied sample customers and benchmark accounts.
6. Create the separate performance database if you intend to use the performance profile:

```sql
CREATE DATABASE IF NOT EXISTS banking_performance_db;
```

The performance profile also expects a `performance_benchmark_results` table in `banking_performance_db`. The benchmark runner writes result rows to this table; the base `database/schema.sql` does not create the performance database or that result table. Ensure the performance profile's database setup has been completed before using its report endpoints.

> **Benchmark safety:** The benchmark runner performs real deposit operations against four dedicated benchmark accounts in the main `banking_db`. It writes benchmark summary rows separately to `banking_performance_db`. Run it only with isolated test data, never against production or important account data.

---

## Prerequisites

- Java Development Kit (JDK) 21.
- Apache Maven, or the Maven wrapper included in the repository.
- MySQL Server 8.
- Node.js and npm compatible with the Vite version in `frontend/package.json`.
- MySQL Workbench (optional).
- Postman (optional).

---

## Environment Configuration

The backend configuration uses environment variables for sensitive values.

| Variable | Purpose |
|---|---|
| `DB_PASSWORD` | Password for the configured MySQL user. The supplied configuration uses `root`. |
| `JWT_SECRET` | Base64-encoded secret used to sign JWTs. |

`JWT_SECRET` must be a strong Base64-encoded key with sufficient length for the configured HMAC signing algorithm. Keep it private and do not commit it to Git.

### Windows PowerShell

```powershell
$env:DB_PASSWORD="your_mysql_password"
$env:JWT_SECRET="your_base64_encoded_secret"
```

### Windows Command Prompt

```cmd
set DB_PASSWORD=your_mysql_password
set JWT_SECRET=your_base64_encoded_secret
```

### macOS / Linux

```bash
export DB_PASSWORD='your_mysql_password'
export JWT_SECRET='your_base64_encoded_secret'
```

The default local setup uses:

- Main database: `banking_db`
- MySQL username: `root`
- Normal backend port: `8080`
- Performance backend port: `8082`
- JWT expiration: 24 hours, according to the project README configuration.

If your MySQL host, username, port, or database name differs, update the relevant values in `src/main/resources/application.properties` and `src/main/resources/application-performance.properties`.

---

## Run the Backend

Open a terminal in the project root, where `pom.xml` is located.

Compile the backend:

```bash
mvn clean compile
```

Run the normal application:

```bash
mvn spring-boot:run
```

The backend is available at:

```text
http://localhost:8080
```

Database health endpoint:

```http
GET http://localhost:8080/api/health/db
```

If using the Maven wrapper on Windows, run `mvnw.cmd` from the project root. For example:

```cmd
mvnw.cmd spring-boot:run
```

---

## Run the Frontend

Open a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite, normally:

```text
http://localhost:5173
```

The backend should be running before using login, account, or transaction features.

Create a production frontend build with:

```bash
npm run build
```

The build output is generated in `frontend/dist/`.

---

## Authentication and Authorization

Finora uses Spring Security and JSON Web Tokens (JWT).

### Login endpoint

```http
POST /api/auth/login
Content-Type: application/json
```

Request:

```json
{
  "username": "your_username",
  "password": "your_password"
}
```

A successful login response includes the username, role, customer ID where applicable, and JWT. The frontend stores the token in browser `sessionStorage` and sends it with protected requests:

```http
Authorization: Bearer <JWT_TOKEN>
```

### Roles

| Role | Intended access |
|---|---|
| `ADMIN` | Administrative customer/user/account management, reporting, and performance report access when enabled. |
| `CUSTOMER` | Own accounts, own transaction history, transaction operations, transaction PIN setup, and own spending analytics. |

Customer account access is resolved from the authenticated user context. The customer portal does not rely on a customer ID supplied by the browser to decide whose accounts to return.

---

## Customer Transaction PIN

Customers can configure a four-digit transaction PIN from the customer portal. During initial setup, the customer must provide the login password, the new PIN, and confirmation of the PIN. The backend checks the login password and requires the PIN and confirmation to match. The PIN is stored as a BCrypt hash in `app_users.transaction_pin_hash`.

The customer interface checks PIN configuration status and prompts for setup when a PIN has not yet been configured. A transaction PIN is required for deposit, withdrawal, and transfer requests. The backend verifies the PIN before invoking the transaction service.

### PIN endpoints

| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | `/api/auth/transaction-pin/setup` | Configure the customer's transaction PIN. | Customer |
| GET | `/api/auth/transaction-pin/status` | Check whether a transaction PIN is configured. | Customer |

Setup request example:

```json
{
  "loginPassword": "your_login_password",
  "pin": "1234",
  "confirmPin": "1234"
}
```

The example PIN is for request-format illustration only. Do not reuse it as a real PIN. Never share a real PIN, password, or JWT in screenshots, logs, or source control.

The PIN is a transaction confirmation layer; it does not replace JWT authentication or role-based authorization.

---

## Customer Spending Analytics

The customer dashboard includes a Spending Analytics section. It requests analytics for the currently authenticated customer and a selected year.

The dashboard presents:

- Total deposits for the selected year.
- Total withdrawals for the selected year.
- Total transfers for the selected year.
- Net cash flow.
- Monthly deposit, withdrawal, and transfer summaries.
- Monthly transaction counts.
- A monthly cash-flow visualization and tabular summary.

Net cash flow is calculated as:

```text
Net Cash Flow = Total Deposits - Total Withdrawals
```

Transfers are reported separately and are not included in this net cash-flow formula. The analytics endpoint validates the requested year and returns data for the authenticated customer's accounts.

### Analytics endpoint

```http
GET /api/customer/analytics?year=2026
```

The `year` query parameter is optional in the backend; the endpoint currently defaults to `2026` if it is omitted. The frontend supplies the selected year.

Example response shape:

```json
{
  "year": 2026,
  "totalDeposits": 7770.00,
  "totalWithdrawals": 12150.00,
  "totalTransfers": 5850.00,
  "netCashFlow": -4380.00,
  "monthlySummary": [
    {
      "monthNumber": 11,
      "deposits": 1960.00,
      "withdrawals": 8760.00,
      "transfers": 3150.00,
      "transactionCount": 22
    }
  ]
}
```

The values above illustrate the response structure from a sample API test; they are not fixed seed data or guaranteed results. Analytics are based on the transaction records and account relationships in the configured database.

---

## REST API Reference

Base URL for the normal backend:

```text
http://localhost:8080
```

Protected endpoints require a valid JWT and the required role. The tables below summarize the controller routes found in the project; actual authorization is also determined by Spring Security configuration.

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/login` | Authenticate and return a JWT. |
| POST | `/api/auth/transaction-pin/setup` | Set up a customer transaction PIN. |
| GET | `/api/auth/transaction-pin/status` | Check transaction PIN setup status. |

### Customers

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/customers` | Register a customer profile. |
| GET | `/api/customers` | Retrieve customer records. |
| GET | `/api/customers/{id}` | Retrieve a customer by ID. |

Example customer request:

```json
{
  "fullName": "Sample Customer",
  "email": "customer@example.com",
  "phone": "9876543210",
  "address": "Punjab, India"
}
```

### Accounts

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/accounts` | Create an account. |
| GET | `/api/accounts` | Retrieve accounts for the administrative workflow. |
| GET | `/api/accounts/customer/{customerId}` | Retrieve accounts for a specified customer in the administrative workflow. |

Example account request:

```json
{
  "customerId": 1,
  "accountType": "SAVINGS",
  "openingBalance": 1000.00
}
```

Supported account types in request validation are `SAVINGS` and `CURRENT`.

### Customer portal

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/customer/accounts` | Retrieve accounts belonging to the logged-in customer. |
| GET | `/api/customer/accounts/{accountId}/transactions` | Retrieve successful transaction history for an account owned by the logged-in customer. |
| GET | `/api/customer/analytics?year=2026` | Retrieve yearly and monthly analytics for the logged-in customer. |

The customer history endpoint also combines failure/rejection information in the customer portal response, as implemented in `CustomerPortalController`.

### Transactions

Base path: `/api/transactions`

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/transactions/deposit` | Deposit into a customer-owned account. Requires transaction PIN. |
| POST | `/api/transactions/withdraw` | Withdraw from a customer-owned account. Requires transaction PIN. |
| POST | `/api/transactions/transfer` | Transfer from a customer-owned source account. Requires transaction PIN. |
| GET | `/api/transactions` | Retrieve transaction records for administrative use. |
| GET | `/api/transactions/account/{accountId}` | Retrieve transactions for an account. |
| GET | `/api/transactions/search` | Search transactions using supported filters. |

Deposit request example:

```json
{
  "accountId": 1,
  "amount": 500.00,
  "description": "Cash deposit",
  "idempotencyKey": "DEPOSIT-TEST-001",
  "transactionPin": "1234"
}
```

Withdrawal request example:

```json
{
  "accountId": 1,
  "amount": 200.00,
  "description": "Cash withdrawal",
  "idempotencyKey": "WITHDRAW-TEST-001",
  "transactionPin": "1234"
}
```

Transfer request example:

```json
{
  "fromAccountId": 1,
  "toAccountId": 2,
  "amount": 100.00,
  "description": "Account transfer",
  "idempotencyKey": "TRANSFER-TEST-001",
  "transactionPin": "1234"
}
```

These PIN values are placeholders only. Use a test PIN configured in your local environment, and never publish a real PIN. Use valid account IDs and a new idempotency key for each new logical transaction.

Transaction search supports these optional parameters:

| Parameter | Description |
|---|---|
| `transactionType` | Filter by transaction type. |
| `status` | Filter by transaction status. |
| `startDate` | Filter from a date/time. |
| `endDate` | Filter up to a date/time. |

Example:

```http
GET /api/transactions/search?transactionType=DEPOSIT&status=SUCCESS
```

### Audit and failed transactions

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/audit` | Retrieve audit records. |
| GET | `/api/audit/transaction/{transactionId}` | Retrieve audit records for a transaction. |
| GET | `/api/failed-transactions` | Retrieve failed and rejected transaction records. |
| GET | `/api/failed-transactions/transaction/{transactionId}` | Retrieve failed records associated with a transaction ID. |

### Admin user management

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/admin/users` | List application users. |
| POST | `/api/admin/users` | Create a customer login account. |

Example request:

```json
{
  "username": "customer1",
  "password": "use_a_strong_password",
  "customerId": 1
}
```

The current controller requires a password of at least 12 characters and a valid existing customer ID. The password is stored as a BCrypt hash.

### Health check

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health/db` | Check database connectivity and return the connected database name. |

### Performance endpoints

These routes are available only when the backend is started with the `performance` Spring profile:

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/performance/results` | Retrieve saved benchmark results. |
| POST | `/api/performance/run` | Start the benchmark asynchronously. |
| GET | `/api/performance/status` | Retrieve benchmark execution status. |

The performance endpoints are intended for an administrator according to the security configuration.

---

## Transaction Processing and Reliability

### Database transactions

Transaction operations use Spring transaction management so related database updates can commit together or roll back when an operation fails. This helps prevent partial balance updates.

### Pessimistic account locking

The transaction service uses database row locking (`SELECT ... FOR UPDATE`) when it reads accounts for balance-changing operations. This coordinates concurrent operations that target the same account.

### Deterministic transfer lock ordering

For transfers, account rows are locked in ascending account ID order. Consistent lock ordering reduces avoidable deadlock risk when multiple transfers execute concurrently.

### Idempotency

Transaction requests include an idempotency key. The backend coordinates key processing so that retrying the same logical request does not apply the same balance change multiple times. Clients should generate a unique key for each new logical transaction and reuse it only when retrying that same request.

### Balance validation

The application validates transaction amounts and available balances. Withdrawals and transfers that exceed the available balance are rejected. The database also defines a non-negative account balance check constraint in the supplied schema.

### Audit and failure tracking

Successful transaction records are associated with audit information. Failed and rejected attempts are stored separately in `failed_transactions`. A rejected attempt can have a null transaction ID when no transaction row was created. The current Java code also records account ID, transaction type, and amount for failed attempts; make sure the database migration in [Database Design](#database-design) has been applied.

---

## Admin Dashboard and Reports

The admin dashboard provides customer and account management, account balance overview, transaction-related reports, failed transaction summaries, and performance reporting.

The current frontend limits the account balance overview to the top 10 account entries. Reports include account activity and daily transaction totals, and failed transaction information is grouped for review. The dashboard also retrieves the saved performance results from the performance API when that profile is running.

The SQL report file contains queries for:

1. Top accounts by transaction volume.
2. Failed transactions grouped by reason.
3. Daily transaction amount grouped by transaction type.
4. Accounts with more than a specified number of transactions.
5. Transaction history for a customer.

---

## Automated Testing

The repository contains these test classes:

- `BankingtransactionsystemApplicationTests`
- `TransactionConcurrencyTest`
- `TransactionIdempotencyTest`
- `TransactionInsufficientBalanceTest`

Run the full test suite from the project root:

```bash
mvn test
```

Run individual test classes:

```bash
mvn -Dtest=TransactionConcurrencyTest test
mvn -Dtest=TransactionIdempotencyTest test
mvn -Dtest=TransactionInsufficientBalanceTest test
```

The tests cover concurrency behavior, duplicate request/idempotency handling, and insufficient-balance rejection. The concurrency scenario is designed to check that concurrent withdrawals do not cause an account balance to become negative.

Test results depend on the local database and environment configuration. Run the tests in your own development environment before describing a test as passing. The test configuration may connect to the configured MySQL database, so use test data and understand the test setup before running the suite.

---

## Performance Benchmark

The project includes an optional performance profile and `PerformanceTestRunner`. The recorded benchmark processes 50,000 deposit transactions for each worker configuration: 1, 5, 10, and 20 workers.

### Recorded benchmark results

| Workers | Transactions | Successful | Failed | Duration (seconds) | Throughput (TPS) |
|---:|---:|---:|---:|---:|---:|
| 1 | 50,000 | 50,000 | 0 | 352.94 | 141.67 |
| 5 | 50,000 | 50,000 | 0 | 106.62 | 468.94 |
| 10 | 50,000 | 50,000 | 0 | 107.04 | 467.11 |
| 20 | 50,000 | 50,000 | 0 | 112.16 | 445.80 |

**Highest recorded throughput:** approximately **468.94 TPS** with 5 workers.

In this recorded run, increasing the worker count beyond five did not improve throughput. This may indicate contention or a database/connection-pool bottleneck; further profiling would be required to determine the exact cause.

### Benchmark data safety

The benchmark runner performs real deposit operations against four dedicated benchmark accounts in the main `banking_db`. Those operations update account balances and create transaction records in the main database. Benchmark summary rows are stored separately in `banking_performance_db`.

Run the benchmark only in an isolated local/test environment after verifying the dedicated benchmark accounts. Do not run it against production, real, or important account data. Starting the performance profile does not itself mean a benchmark has run; the benchmark is triggered by its run endpoint or runner invocation.

### Run the performance profile

The performance profile uses `application-performance.properties` and is configured for port `8082`:

```bash
mvn spring-boot:run -Dspring-boot.run.profiles=performance
```

For Windows Maven wrapper:

```cmd
mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=performance"
```

The frontend Vite configuration proxies `/api/performance` requests to `http://localhost:8082`. The normal banking backend runs separately on port `8080`.

**Do not call `POST /api/performance/run` unless you intentionally want to execute the benchmark and have confirmed that the database contains isolated test data.** The results table can be viewed with the GET endpoint without starting another benchmark.

See `docs/performance-report.md` for the detailed recorded report and SQL execution-plan notes. These are historical measurements and are not a performance guarantee for other machines or database configurations.

---

## Logging

The backend uses Logback and the Logstash Logback Encoder to produce structured JSON logs. Transaction-related log events can include fields such as:

- Timestamp.
- Message and log level.
- Transaction ID, where available.
- Account ID.
- Thread information.
- Operation type.
- Result or outcome.
- Duration.
- Error category for rejected or failed operations, where available.

A rejected request may not have a transaction ID if no transaction record was created. Passwords, transaction PINs, JWTs, and database credentials must never be written to application logs.

Generated log files are runtime artifacts. They should generally be excluded from source control rather than committed with application source code.

---

## Documentation and SQL Reports

| File | Description |
|---|---|
| `docs/architecture.md` | Application architecture and transaction-processing flow. |
| `docs/er-diagram.md` | Database entities and relationships. |
| `docs/performance-report.md` | Historical benchmark results and performance analysis. |
| `database/schema.sql` | Main banking database schema. |
| `database/seed-data.sql` | Sample customers, accounts, and benchmark accounts. |
| `database/performance-queries.sql` | SQL reporting queries. |

---

## Troubleshooting

| Problem | Checks |
|---|---|
| Backend cannot connect to MySQL | Confirm MySQL is running, `banking_db` exists, and `DB_PASSWORD` is correct. |
| JWT secret error | Set a valid Base64-encoded `JWT_SECRET` before starting Spring Boot. |
| Login fails with a table/column error | Confirm `app_users` exists and includes `transaction_pin_hash`; check that the username is active and its password is stored as a BCrypt hash. |
| Transaction PIN setup fails | Confirm the authenticated user has the `CUSTOMER` role, the login password is correct, and the PIN and confirmation meet the four-digit requirement. |
| Transaction PIN column error | Confirm `app_users.transaction_pin_hash` exists. |
| Failed transaction insert/query fails | Confirm the `failed_transactions` table includes `account_id`, `transaction_type`, and `amount` as required by the current repository code. |
| Customer analytics endpoint fails | Confirm the customer is authenticated, the analytics repository is configured, and the transaction/account tables contain the expected records. |
| Frontend cannot reach the API | Start the normal backend on port `8080`; restart Vite if its proxy configuration has changed. |
| Vite says another process is using port `5173` | Check whether a Vite server is already running in another terminal; use that server or stop the old process before starting another. |
| Performance endpoints return not found | Start the backend with the `performance` profile on port `8082`. |
| Performance results query fails | Confirm `banking_performance_db` and `performance_benchmark_results` exist and the performance datasource is configured. |
| Benchmark cannot find its accounts | Load the seed data and verify the four dedicated benchmark accounts are present and active. |

---

## Security Notes

- Keep `DB_PASSWORD` and `JWT_SECRET` outside source control.
- Never commit `.env` files, real credentials, access tokens, or customer secrets.
- Store login passwords and transaction PINs as BCrypt hashes, never plain text.
- Do not share real transaction PINs in screenshots, logs, documentation, or support messages.
- Use strong, unique passwords for administrator and customer accounts.
- Keep JWT signing secrets private and rotate them if exposed.
- Use HTTPS and secure deployment configuration before exposing the application publicly.
- Run performance benchmarks only against isolated test data because they modify account balances and create transaction records.
- Review authorization rules before exposing administrative, audit, or transaction endpoints publicly.

---

## Future Improvements

- Add broader automated integration tests for authentication, transaction PIN verification, analytics, and reporting endpoints.
- Add production deployment configuration for the frontend and backend.
- Add database migration/versioning tooling so schema changes can be applied consistently.
- Add monitoring for database connections, transaction latency, and application health.
- Expand administrative reporting and filtering.
- Profile database queries and connection-pool behavior under different workloads.
- Add transaction PIN attempt throttling and lockout controls before production deployment.
- Review and strengthen endpoint-level authorization for all administrative and reporting routes.

---

## Author

**Finora – Banking Transaction Processing System**

A full-stack project demonstrating React frontend development, Spring Boot REST API design, MySQL integration, JWT authentication, transaction PIN verification, banking transaction processing, concurrency control, idempotency, audit and failure tracking, customer analytics, automated testing, and performance analysis.
