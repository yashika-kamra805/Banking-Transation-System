# Banking Transaction Processing System

A Java-based banking transaction processing backend built using Spring Boot, JDBC, and MySQL. The system supports customer and account management, secure transaction processing, transaction auditing, idempotency, concurrent transaction handling, and performance benchmarking.

## 1. Technologies Used

- Java 21
- Spring Boot 3.5.6
- Maven
- MySQL 8
- JDBC and JdbcTemplate
- HikariCP connection pooling
- JUnit 5
- SLF4J and Logback
- Logstash Logback Encoder for structured JSON logging
- Postman
- MySQL Workbench

## 2. Main Features

- Customer management
- Bank account management
- Deposit and withdrawal operations
- Money transfers between accounts
- Transaction history and search
- Transaction audit records
- Failed transaction tracking
- Idempotency key handling
- Concurrent transaction processing
- Pessimistic account locking
- Deterministic account locking for transfers
- Custom exception handling
- Structured JSON logging
- Database connection health check
- Performance benchmarking

## 3. Project Structure

```text
bankingtransactionsystem/
├── src/
│   ├── main/
│   │   ├── java/com/banking/bankingtransactionsystem/
│   │   │   ├── controller/
│   │   │   ├── model/
│   │   │   ├── repository/
│   │   │   ├── service/
│   │   │   ├── exception/
│   │   │   ├── performance/
│   │   │   ├── DatabaseController.java
│   │   │   └── BankingtransactionsystemApplication.java
│   │   └── resources/
│   │       ├── application.properties
│   │       ├── application-performance.properties
│   │       └── logback-spring.xml
│   └── test/
│       └── java/com/banking/bankingtransactionsystem/
│           ├── BankingtransactionsystemApplicationTests.java
│           ├── TransactionConcurrencyTest.java
│           ├── TransactionIdempotencyTest.java
│           └── TransactionInsufficientBalanceTest.java
├── database/
│   ├── schema.sql
│   ├── seed-data.sql
│   └── performance-queries.sql
├── docs/
│   ├── architecture.md
│   ├── er-diagram.md
│   └── performance-report.md
├── pom.xml
└── README.md
```

## 4. Database Configuration

The application uses MySQL 8.

Main database: `banking_db`

Performance database: `banking_performance_db`

Main database tables:

- customers
- accounts
- transactions
- transaction_audit
- failed_transactions
- idempotency_key_locks

### Database Setup

1. Install and start MySQL 8.
2. Open MySQL Workbench.
3. Execute `database/schema.sql`.
4. Execute `database/seed-data.sql`.
5. Configure the required database connection settings.

The performance benchmark uses a separate database to isolate benchmark transactions from the main application database.

### Database Credentials

Database credentials are supplied through the `DB_PASSWORD` environment variable.

Do not commit database passwords or other secrets to GitHub.

## 5. Running the Application

### Prerequisites

- Java 21 or later
- Maven
- MySQL 8

### Configure Environment Variable

Set the `DB_PASSWORD` environment variable on your system using your MySQL database password.

The application reads this variable through its Spring Boot configuration.

### Compile the Project

```bash
mvn clean compile
```

### Run the Application

```bash
mvn spring-boot:run
```

Default application port: `8080`

### Database Health Check

```text
GET http://localhost:8080/api/health/db
```

## 6. Transaction Processing and Safety

The system uses pessimistic locking through MySQL `SELECT ... FOR UPDATE` to protect account balances during concurrent transactions.

For transfers, account rows are locked in ascending account ID order to reduce avoidable deadlock risk.

Idempotency keys prevent duplicate transaction requests from applying the same balance update more than once.

The system also maintains:

- Transaction records
- Audit records
- Failed transaction records
- Structured transaction logs

## 7. Automated Testing

The project includes automated tests for important transaction scenarios.

### Run All Tests

```bash
mvn test
```

### Run Individual Tests

```bash
mvn -Dtest=TransactionConcurrencyTest test
```

```bash
mvn -Dtest=TransactionIdempotencyTest test
```

```bash
mvn -Dtest=TransactionInsufficientBalanceTest test
```

### Test Scenarios

1. Concurrent withdrawals: verifies that account balances remain consistent when multiple withdrawals are attempted simultaneously.
2. Idempotency: verifies that duplicate requests do not credit an account twice.
3. Insufficient balance: verifies that an unsuccessful withdrawal does not change the account balance and that the failure is recorded.

## 8. Performance Benchmark

The performance benchmark processes 50,000 transactions for each worker configuration.

| Workers | Transactions | Successful | Failed | Time (seconds) | TPS |
|---:|---:|---:|---:|---:|---:|
| 1 | 50,000 | 50,000 | 0 | 352.94 | 141.67 |
| 5 | 50,000 | 50,000 | 0 | 106.62 | 468.94 |
| 10 | 50,000 | 50,000 | 0 | 107.04 | 467.11 |
| 20 | 50,000 | 50,000 | 0 | 112.16 | 445.80 |

**Best measured throughput:** 468.94 transactions per second with 5 workers.

All four configurations completed with zero reported failures.

The benchmark uses a separate performance database and dedicated benchmark accounts.

See `docs/performance-report.md` for detailed results and SQL execution-plan analysis.

## 9. SQL Reports

The project includes five SQL reports in `database/performance-queries.sql`:

1. Top 10 accounts by transaction volume.
2. Failed transactions grouped by reason.
3. Daily transaction amount by transaction type.
4. Accounts with more than a specified number of transactions.
5. Complete transaction history for a customer.

EXPLAIN analysis is documented in the performance report.

## 10. API Testing

REST APIs can be tested using Postman.

The application provides endpoints for:

- Customer management
- Account management
- Deposits
- Withdrawals
- Transfers
- Transaction history and search
- Database health checks

Base URL:

```text
http://localhost:8080/api/transactions
```

### Transaction Endpoints

| HTTP Method | Endpoint | Description |
|---|---|---|
| POST | `/deposit` | Deposit money into an account |
| POST | `/withdraw` | Withdraw money from an account |
| POST | `/transfer` | Transfer money between accounts |
| GET | `/` | Retrieve all transactions |
| GET | `/account/{accountId}` | Retrieve transactions for an account |
| GET | `/search` | Search transactions using optional filters |

### Customer Management Endpoints

### Account Management Endpoints

Base URL:

```text
http://localhost:8080/api/accounts
```

| HTTP Method | Endpoint | Description | Success Status |
|---|---|---|---|
| POST | `/` | Create a bank account | 201 Created |
| GET | `/` | Retrieve all accounts | 200 OK |
| GET | `/customer/{customerId}` | Retrieve accounts belonging to a customer | 200 OK |

### Create Account

**POST** `/api/accounts`

Example request:

```json
{
  "customerId": 1,
  "accountType": "SAVINGS",
  "openingBalance": 1000.00
}
```

Supported account types:

- `SAVINGS`
- `CURRENT`

Validation rules:

- Customer ID must be greater than zero.
- Account type must be SAVINGS or CURRENT.
- Opening balance is required and cannot be negative.

The successful response contains the created account.

### Retrieve All Accounts

**GET** `/api/accounts`

Returns all bank accounts.

### Retrieve Accounts by Customer ID

**GET** `/api/accounts/customer/{customerId}`

Example:

```text
GET /api/accounts/customer/1
```

Returns the accounts associated with the specified customer.


Base URL:

```text
http://localhost:8080/api/customers
```

| HTTP Method | Endpoint | Description | Success Status |
|---|---|---|---|
| POST | `/` | Register a new customer | 201 Created |
| GET | `/` | Retrieve all customers | 200 OK |
| GET | `/{id}` | Retrieve a customer by ID | 200 OK |

### Register Customer

**POST** `/api/customers`

Example request:

```json
{
  "fullName": "Sample Customer",
  "email": "customer@example.com",
  "phone": "9876543210",
  "address": "Punjab, India"
}
```

Example success response:

```text
Customer registered successfully
```

### Retrieve All Customers

**GET** `/api/customers`

Returns the list of registered customers.

### Retrieve Customer by ID

**GET** `/api/customers/{id}`

Example:

```text
GET /api/customers/1
```

Returns the customer matching the supplied ID.


### Deposit Request

**POST** `/api/transactions/deposit`

```json
{
  "accountId": 4,
  "amount": 500.00,
  "description": "Cash deposit",
  "idempotencyKey": "DEPOSIT-001"
}
```

### Withdrawal Request

**POST** `/api/transactions/withdraw`

```json
{
  "accountId": 4,
  "amount": 200.00,
  "description": "Cash withdrawal",
  "idempotencyKey": "WITHDRAW-001"
}
```

### Transfer Request

**POST** `/api/transactions/transfer`

```json
{
  "fromAccountId": 4,
  "toAccountId": 5,
  "amount": 100.00,
  "description": "Account transfer",
  "idempotencyKey": "TRANSFER-001"
}
```

### Transaction Search

**GET** `/api/transactions/search`

Optional query parameters:

| Parameter | Description |
|---|---|
| `transactionType` | Filter by transaction type |
| `status` | Filter by transaction status |
| `startDate` | Filter transactions from a date and time |
| `endDate` | Filter transactions up to a date and time |

Example:

```text
GET /api/transactions/search?transactionType=DEPOSIT&status=SUCCESS
```

Date parameters use ISO date-time format.

### Request Validation

The transaction endpoints validate:

- Account IDs must be greater than zero.
- Transaction amounts must be at least 0.01.
- Idempotency keys are required.
- Required request fields cannot be null.

Invalid requests return HTTP 400.

Successful deposit, withdrawal, and transfer requests return HTTP 201.

### Other Application Endpoints

The application also provides customer management, account management, and database health-check endpoints.
### Database Health Check

| Method | Endpoint | Description | Success Response |
|---|---|---|---|
| GET | `/api/health/db` | Checks database connectivity and returns the connected database name | `Database connected successfully: banking_db` |

**Example response:**
```text
Database connected successfully: banking_db
```

This endpoint can be used to verify that the Spring Boot application can communicate with the configured MySQL database.


## 11. Documentation

Additional project documentation:

- `docs/architecture.md` — System architecture, transaction lifecycle, concurrency control, and failure handling.
- `docs/er-diagram.md` — Database entities, relationships, and constraints.
- `docs/performance-report.md` — Benchmark results, performance analysis, and SQL EXPLAIN findings.
- `database/schema.sql` — Database schema.
- `database/seed-data.sql` — Initial database records.
- `database/performance-queries.sql` — SQL reporting queries.

## 12. Future Improvements

- Add a web-based administration dashboard.
- Improve database query performance for larger datasets.
- Add detailed monitoring and metrics.
- Expand automated integration testing.
- Add deployment configuration.

## 13. Security Notes

- Database credentials must be stored outside source control.
- Use environment variables or secure configuration mechanisms for sensitive values.
- Never commit passwords, API keys, or other secrets to GitHub.
- Validate transaction requests before processing.
