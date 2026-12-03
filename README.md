# Finora – Full-Stack Banking Transaction Management System

Finora is a full-stack banking transaction management application. It combines a React-based user interface with a Java Spring Boot REST API and a MySQL database. The application supports customer and account management, authenticated customer banking operations, transaction history, administrative monitoring, audit records, and performance benchmarking.

The backend also includes transaction safeguards such as database row locking, idempotency-key handling, validation, and transaction auditing.

---

## Contents

- [Features](#features)
- [Technology Stack](#technology-stack)
- [Application Architecture](#application-architecture)
- [Project Structure](#project-structure)
- [Database](#database)
- [Prerequisites](#prerequisites)
- [Configuration](#configuration)
- [Run the Backend](#run-the-backend)
- [Run the Frontend](#run-the-frontend)
- [Authentication and Roles](#authentication-and-roles)
- [REST API Reference](#rest-api-reference)
- [Transaction Processing and Reliability](#transaction-processing-and-reliability)
- [Testing](#testing)
- [Performance Benchmark](#performance-benchmark)
- [Logging](#logging)
- [Documentation and SQL Reports](#documentation-and-sql-reports)
- [Troubleshooting](#troubleshooting)
- [Security Notes](#security-notes)
- [Future Improvements](#future-improvements)

---

## Features

### Customer features

- Secure login using username and password.
- View accounts associated with the authenticated customer.
- View transaction history for an account.
- Perform deposits and withdrawals.
- Transfer money between accounts.
- Receive transaction success or validation/error responses.

### Administrator features

- Admin dashboard with system overview information.
- Register and view customers.
- Create and view bank accounts.
- View transaction records.
- Review failed transactions and transaction audit records.
- View banking reports, including account transaction volume and daily transaction totals.
- View database connectivity status.
- View performance reports when the application is run with the performance profile.
- Create customer login accounts and review registered application users.

### Backend and transaction features

- RESTful APIs built with Spring Boot.
- MySQL persistence using JDBC and `JdbcTemplate`.
- JWT-based authentication and role-based authorization.
- Deposit, withdrawal, and account-to-account transfer processing.
- Transaction history and filtered transaction search.
- Idempotency-key handling to prevent a repeated request from applying the same transaction more than once.
- Pessimistic account locking using MySQL row locks (`SELECT ... FOR UPDATE`).
- Consistent account-lock ordering during transfers to reduce avoidable deadlock risk.
- Transaction audit records and failed/rejected transaction tracking.
- Request validation and centralized exception handling.
- Structured JSON application logging.
- Automated tests for transaction behavior and concurrency-related scenarios.
- An optional performance profile for running and viewing transaction benchmarks.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, JavaScript, HTML, CSS |
| Frontend tooling | Vite 8, npm |
| Backend | Java 21, Spring Boot 3.5.6, Spring Web |
| Security | Spring Security, JWT (JJWT 0.12.6), BCrypt password encoder |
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
                    ┌──────────────────────────┐
                    │      React + Vite        │
                    │   Finora Web Interface   │
                    └────────────┬─────────────┘
                                 │ HTTP / REST
                                 ▼
                    ┌──────────────────────────┐
                    │     Spring Boot API      │
                    │                          │
                    │ Controllers / Services   │
                    │ JWT Authentication       │
                    │ Validation / Exceptions  │
                    │ Transaction Processing   │
                    └────────────┬─────────────┘
                                 │ JDBC
                                 ▼
                    ┌──────────────────────────┐
                    │         MySQL 8          │
                    │                          │
                    │ Customers / Accounts     │
                    │ Transactions / Audit     │
                    │ Failed Transactions      │
                    │ Application Users        │
                    └──────────────────────────┘
```

The Vite development server proxies `/api` requests to the Spring Boot application on port `8080`. Requests under `/api/performance` are proxied to port `8082`, which is used by the optional performance profile.

---

## Project Structure

The main folders and files in the repository are organized as follows:

```text
bankingtransactionsystem/
│
├── database/
│   ├── schema.sql
│   ├── seed-data.sql
│   └── performance-queries.sql
│
├── docs/
│   ├── architecture.md
│   ├── er-diagram.md
│   └── performance-report.md
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── AdminDashboard.jsx
│   │   ├── App.jsx
│   │   ├── App.css
│   │   ├── api.js
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.js
│
├── src/
│   ├── main/
│   │   ├── java/com/banking/bankingtransactionsystem/
│   │   │   ├── auth/
│   │   │   ├── config/
│   │   │   ├── controller/
│   │   │   ├── exception/
│   │   │   ├── model/
│   │   │   ├── performance/
│   │   │   ├── repository/
│   │   │   ├── service/
│   │   │   ├── Account.java
│   │   │   ├── DatabaseController.java
│   │   │   └── BankingtransactionsystemApplication.java
│   │   └── resources/
│   │       ├── application.properties
│   │       ├── application-performance.properties
│   │       └── logback-spring.xml
│   │
│   └── test/
│       ├── java/
│       └── resources/
│
├── pom.xml
└── README.md
```

`target/`, `node_modules/`, and generated frontend build output are build/runtime artifacts and are not required to understand or build the source project.

---

## Database

Finora uses MySQL 8. The main database configured in the application is:

```text
banking_db
```

The `database/schema.sql` file creates the following banking tables:

| Table | Purpose |
|---|---|
| `customers` | Customer profile information |
| `accounts` | Bank account details and balances |
| `transactions` | Deposit, withdrawal, and transfer records |
| `transaction_audit` | Audit actions associated with transactions |
| `failed_transactions` | Failed and rejected transaction attempts |
| `idempotency_key_locks` | Coordinates idempotency-key processing |

The authentication repository also reads and writes an `app_users` table. **The current `database/schema.sql` file does not create this table**, so create it once in `banking_db` before using login or admin user-management functionality:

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
    PRIMARY KEY (user_id),
    UNIQUE KEY uk_app_users_username (username),
    UNIQUE KEY uk_app_users_customer (customer_id),
    CONSTRAINT fk_app_users_customer
        FOREIGN KEY (customer_id) REFERENCES customers(customer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

The application expects passwords in `app_users.password_hash` to be BCrypt hashes. Do not store plain-text passwords. Create an initial administrator account with a BCrypt hash generated by a trusted BCrypt utility, then use that account to sign in and create customer login accounts. The repository does not include a ready-to-use default admin username or password.

### Database setup

1. Install and start MySQL 8.
2. Open MySQL Workbench or another MySQL client.
3. Execute `database/schema.sql` to create `banking_db` and its banking tables.
4. Execute the `app_users` table SQL shown above.
5. Execute `database/seed-data.sql` if you want the sample customers and dedicated benchmark accounts.
6. Configure `DB_PASSWORD` and `JWT_SECRET` as described below.

The application configuration also references a separate database named `banking_performance_db`. It is used by the optional performance profile to store benchmark results. Create it before starting the application with that profile:

```sql
CREATE DATABASE IF NOT EXISTS banking_performance_db;
```

The performance code writes benchmark results to `performance_benchmark_results`. Ensure that table exists in `banking_performance_db` before requesting a benchmark or viewing benchmark results. The performance runner writes the result rows; the database schema script in this repository does not create the performance database or its result table.

> **Important:** The performance benchmark executes real deposit operations against the four dedicated benchmark accounts in `banking_db`. Use a local test database and the sample benchmark accounts. Do not run it against real or important account data.

---

## Prerequisites

Install the following before running the project:

- Java Development Kit (JDK) 21.
- Apache Maven (or use the Maven wrapper if it is available in your checkout).
- MySQL Server 8.
- Node.js compatible with the Vite version in `frontend/package.json` and npm.
- MySQL Workbench (optional, for database management).
- Postman (optional, for API testing).

---

## Configuration

The backend reads database and JWT settings from environment variables.

### Required environment variables

| Variable | Purpose |
|---|---|
| `DB_PASSWORD` | Password for the configured MySQL user (the current properties use `root`) |
| `JWT_SECRET` | Base64-encoded secret used to sign JWTs |

`JWT_SECRET` must be a valid Base64-encoded key with sufficient key length for the configured HMAC algorithm. Generate a strong random secret for local development and keep it private. Do not use an example or publicly shared secret in a deployed application.

### Windows PowerShell

Set the variables in the terminal where you will run the backend:

```powershell
$env:DB_PASSWORD="your_mysql_password"
$env:JWT_SECRET="your_base64_encoded_secret"
```

### macOS / Linux

```bash
export DB_PASSWORD='your_mysql_password'
export JWT_SECRET='your_base64_encoded_secret'
```

The current default backend configuration uses:

- Main database: `banking_db`
- MySQL username: `root`
- Backend port: `8080`
- JWT expiration: 24 hours (`86400000` milliseconds)

If your MySQL username, host, port, or database differs, update the corresponding values in `src/main/resources/application.properties` and, for the performance profile, `src/main/resources/application-performance.properties`.

---

## Run the Backend

Open a terminal in the project root (the folder containing `pom.xml`).

### Compile the project

```bash
mvn clean compile
```

### Run the application

```bash
mvn spring-boot:run
```

The backend starts at:

```text
http://localhost:8080
```

### Database health check

```http
GET http://localhost:8080/api/health/db
```

This endpoint checks the application's connection to the configured main database.

---

## Run the Frontend

Open a second terminal and move into the frontend directory:

```bash
cd frontend
```

Install the dependencies:

```bash
npm ci
```

Start the Vite development server:

```bash
npm run dev
```

Open the local URL printed by Vite in your terminal (Vite commonly uses `http://localhost:5173`).

The frontend's `vite.config.js` proxies API requests to the backend at `http://localhost:8080`. Start the backend before using login and dashboard features.

To create a production frontend build:

```bash
npm run build
```

The generated build is placed in `frontend/dist/`. The repository does not include a production web-server deployment configuration for serving this build.

---

## Authentication and Roles

Finora uses Spring Security and JSON Web Tokens (JWT).

### Login

```http
POST /api/auth/login
Content-Type: application/json
```

Example request:

```json
{
  "username": "your_username",
  "password": "your_password"
}
```

A successful login returns the username, role, customer ID (when applicable), and JWT. The frontend stores the token in browser `sessionStorage` and sends it in the `Authorization` header for protected API requests:

```http
Authorization: Bearer <JWT_TOKEN>
```

### Roles

| Role | Access |
|---|---|
| `ADMIN` | Administrative user management, customer/account management, transaction and reporting views, and performance endpoints when enabled |
| `CUSTOMER` | Own accounts, own account transaction history, and customer transaction operations |

The customer portal obtains the customer ID from the authenticated user rather than accepting an arbitrary customer ID from the browser for account listing.

---

## REST API Reference

Base backend URL:

```text
http://localhost:8080
```

Protected endpoints require a valid JWT unless otherwise stated. Access is also restricted by role and security configuration.

### Authentication

| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | `/api/auth/login` | Authenticate a user and return a JWT | Public |

### Customer management

| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | `/api/customers` | Register a customer | Admin |
| GET | `/api/customers` | Retrieve all customers | Admin |
| GET | `/api/customers/{id}` | Retrieve a customer by ID | Admin |

Example customer request:

```json
{
  "fullName": "Sample Customer",
  "email": "customer@example.com",
  "phone": "9876543210",
  "address": "Punjab, India"
}
```

### Account management

| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | `/api/accounts` | Create a bank account | Authenticated user; intended for admin workflow |
| GET | `/api/accounts` | Retrieve all accounts | Authenticated user; used by admin dashboard |
| GET | `/api/accounts/customer/{customerId}` | Retrieve accounts for a customer ID | Authenticated user; used by admin workflow |

Example account request:

```json
{
  "customerId": 1,
  "accountType": "SAVINGS",
  "openingBalance": 1000.00
}
```

Supported account types in the request validation:

- `SAVINGS`
- `CURRENT`

### Customer portal

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/api/customer/accounts` | Retrieve accounts belonging to the logged-in customer | Customer |
| GET | `/api/customer/accounts/{accountId}/transactions` | Retrieve transaction history for an account owned by the logged-in customer | Customer |

### Transactions

Base path: `/api/transactions`

| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | `/deposit` | Deposit money into an account | Customer |
| POST | `/withdraw` | Withdraw money from an account | Customer |
| POST | `/transfer` | Transfer money between accounts | Customer |
| GET | `/` | Retrieve all transactions | Admin |
| GET | `/account/{accountId}` | Retrieve transactions for an account | Admin |
| GET | `/search` | Search transactions using supported filters | Admin |

#### Deposit request

```http
POST /api/transactions/deposit
```

```json
{
  "accountId": 1,
  "amount": 500.00,
  "description": "Cash deposit",
  "idempotencyKey": "DEPOSIT-TEST-001"
}
```

#### Withdrawal request

```http
POST /api/transactions/withdraw
```

```json
{
  "accountId": 1,
  "amount": 200.00,
  "description": "Cash withdrawal",
  "idempotencyKey": "WITHDRAW-TEST-001"
}
```

#### Transfer request

```http
POST /api/transactions/transfer
```

```json
{
  "fromAccountId": 1,
  "toAccountId": 2,
  "amount": 100.00,
  "description": "Account transfer",
  "idempotencyKey": "TRANSFER-TEST-001"
}
```

Use account IDs that exist in your local database. Use a new idempotency key for each new logical transaction. Reusing a key is intended to prevent the same request from being applied again.

#### Transaction search parameters

The search endpoint supports optional query parameters:

| Parameter | Description |
|---|---|
| `transactionType` | Filter by transaction type |
| `status` | Filter by transaction status |
| `startDate` | Filter transactions from a date/time |
| `endDate` | Filter transactions up to a date/time |

Example:

```http
GET /api/transactions/search?transactionType=DEPOSIT&status=SUCCESS
```

Date values should use the ISO date-time format expected by the backend.

### Audit and failed transactions

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/api/audit` | Retrieve audit records | Authenticated user; used by admin dashboard |
| GET | `/api/audit/transaction/{transactionId}` | Retrieve audit records for a transaction | Authenticated user |
| GET | `/api/failed-transactions` | Retrieve failed/rejected transaction records | Authenticated user; used by admin dashboard |
| GET | `/api/failed-transactions/transaction/{transactionId}` | Retrieve failed records for a transaction | Authenticated user |

### Admin user management

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/api/admin/users` | List application users | Admin |
| POST | `/api/admin/users` | Create a customer login account | Admin |

Example request to create a customer login:

```json
{
  "username": "customer1",
  "password": "use_a_strong_password",
  "customerId": 1
}
```

The current controller requires a password of at least 12 characters and a valid existing customer ID. The password is stored as a BCrypt hash.

### Health check

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/api/health/db` | Check database connectivity and return the connected database name | Public |

### Performance endpoints

These endpoints are available only when the backend is started with the `performance` Spring profile:

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/api/performance/results` | Retrieve saved benchmark results | Admin |
| POST | `/api/performance/run` | Start the benchmark asynchronously | Admin |
| GET | `/api/performance/status` | Retrieve benchmark execution status | Admin |

---

## Transaction Processing and Reliability

### Pessimistic locking

The transaction service locks account rows while processing balance changes. This helps prevent concurrent requests from reading and updating the same balance in an unsafe order.

### Transfer lock ordering

For transfers, the service locks the two account rows in ascending account ID order. A consistent lock order helps reduce avoidable deadlock risk when transfers run concurrently.

### Idempotency

Transaction requests include an idempotency key. The backend checks and coordinates key usage so that a repeated request with the same key does not apply the same balance update multiple times.

### Audit and failure tracking

The system stores transaction records and related audit information. Failed or rejected attempts are recorded separately in `failed_transactions`. A failed attempt may not have a transaction ID if the request was rejected before a transaction record was created.

### Validation

Transaction request validation includes checks for required values, valid account IDs, positive transaction amounts, and required idempotency keys. The backend also checks business rules such as sufficient balance before completing withdrawals or transfers.

---

## Testing

The repository contains the following test classes:

- `BankingtransactionsystemApplicationTests`
- `TransactionConcurrencyTest`
- `TransactionIdempotencyTest`
- `TransactionInsufficientBalanceTest`

Run the full test suite from the project root:

```bash
mvn test
```

Run an individual test class:

```bash
mvn -Dtest=TransactionConcurrencyTest test
mvn -Dtest=TransactionIdempotencyTest test
mvn -Dtest=TransactionInsufficientBalanceTest test
```

The concurrency test checks concurrent transaction behavior. The idempotency test checks duplicate-request handling. The insufficient-balance test covers a transaction that should be rejected when the available balance is inadequate.

Test outcomes depend on the current environment and database configuration. Run the tests locally before reporting them as passing.

---

## Performance Benchmark

The project includes an optional performance profile and a benchmark runner. The recorded report processes 50,000 deposit transactions for each worker configuration: 1, 5, 10, and 20 workers.

### Recorded results

| Workers | Transactions | Successful | Failed | Time (seconds) | Throughput (TPS) |
|---:|---:|---:|---:|---:|---:|
| 1 | 50,000 | 50,000 | 0 | 352.94 | 141.67 |
| 5 | 50,000 | 50,000 | 0 | 106.62 | 468.94 |
| 10 | 50,000 | 50,000 | 0 | 107.04 | 467.11 |
| 20 | 50,000 | 50,000 | 0 | 112.16 | 445.80 |

**Best recorded throughput:** 468.94 transactions per second with 5 workers.

In this recorded test, increasing the worker count beyond five did not improve throughput. This may indicate contention or a database/connection-pool bottleneck; further profiling would be needed to identify the exact cause.

### Important benchmark safety note

The benchmark runner performs deposit operations against four dedicated accounts identified by their account numbers in `PerformanceTestRunner`. The transactions update balances and create transaction records in the main `banking_db` database. Benchmark summary rows are stored separately in `banking_performance_db`.

Run the benchmark only in an isolated local/test environment after loading the supplied seed data and confirming that the four benchmark accounts are present and active. Do not run it against production, real, or important account data.

### Enable the performance profile

The performance profile uses `application-performance.properties` and runs the backend on port `8082`:

```bash
mvn spring-boot:run -Dspring-boot.run.profiles=performance
```

The frontend Vite configuration already proxies `/api/performance` requests to `http://localhost:8082`. For the normal banking application, run the default profile on port `8080` as described earlier.

See `docs/performance-report.md` for the detailed recorded report and SQL execution-plan observations. The benchmark results above are historical recorded measurements, not a guarantee of performance on another machine.

---

## Logging

Finora uses Logback with the Logstash Logback Encoder to emit structured JSON logs to the console.

Transaction log events can include fields such as:

- `@timestamp`
- `message`
- `result`
- `transactionId`
- `accountId`
- `thread`
- `operation`
- `durationMs`

Rejected attempts may include an error category and may not have a transaction ID if no transaction row was created. Never write passwords, JWTs, or other secrets to application logs.

---

## Documentation and SQL Reports

Additional documentation is available in the repository:

| File | Description |
|---|---|
| `docs/architecture.md` | Application architecture and transaction-processing details |
| `docs/er-diagram.md` | Database entities and relationships |
| `docs/performance-report.md` | Recorded benchmark results and performance analysis |
| `database/schema.sql` | Main banking database schema |
| `database/seed-data.sql` | Sample customers and dedicated benchmark accounts |
| `database/performance-queries.sql` | SQL reporting queries |

The SQL report file includes queries for:

1. Top accounts by transaction volume.
2. Failed transactions grouped by reason.
3. Daily transaction amount grouped by transaction type.
4. Accounts with more than a specified number of transactions.
5. Transaction history for a customer.

---

## Troubleshooting

| Problem | Things to check |
|---|---|
| Backend cannot connect to MySQL | Confirm MySQL is running, `banking_db` exists, and `DB_PASSWORD` is correct. |
| Application reports a missing JWT secret | Set `JWT_SECRET` to a valid Base64-encoded secret before starting Spring Boot. |
| Login fails or reports a database table error | Confirm `app_users` exists, an active user is present, the username is correct, and the stored password is a BCrypt hash. |
| Frontend cannot reach the API | Start the backend on port `8080`, then restart the Vite development server if needed. |
| Customer cannot view accounts | Confirm the user has role `CUSTOMER`, has a valid `customer_id`, and that customer has accounts. |
| Performance endpoints return not found | Start the backend with the `performance` profile; it runs on port `8082`. |
| Benchmark cannot find its accounts | Execute `database/seed-data.sql` and verify the four dedicated benchmark accounts are active. |
| Benchmark result query fails | Confirm `banking_performance_db` and `performance_benchmark_results` exist. |

---

## Security Notes

- Keep `DB_PASSWORD` and `JWT_SECRET` outside source control.
- Do not commit real credentials, tokens, or private configuration files.
- Store user passwords as BCrypt hashes, never as plain text.
- Use strong, unique passwords for administrator and customer accounts.
- Keep JWT signing secrets private and rotate them if they are exposed.
- Use HTTPS and secure deployment configuration before exposing the application publicly.
- Run performance tests only against isolated test data.
- Review authorization rules before exposing administrative or transaction endpoints in a public deployment.

---

## Future Improvements

- Add broader automated integration and end-to-end tests.
- Add production deployment configuration for the frontend and backend.
- Add monitoring and metrics for database connections, transaction latency, and application health.
- Expand reporting and administrative controls.
- Improve database query performance for larger datasets.
- Add automated database migration/versioning support.

---

## Author

**Finora – Banking Transaction Management System**

A full-stack project demonstrating frontend development, REST API design, database integration, authentication, transaction processing, concurrency control, and performance analysis.
