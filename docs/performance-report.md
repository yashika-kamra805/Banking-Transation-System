# Finora – Banking Transaction Processing System: Performance Benchmark Report

## 1. Objective

Evaluate transaction-processing throughput under different worker-thread concurrency levels using the project's `PerformanceTestRunner`.

## 2. Test Configuration

| Parameter | Configuration |
|---|---|
| Language | Java 21 |
| Framework | Spring Boot 3.5.6 |
| Database | MySQL 8 |
| Connection pool | HikariCP |
| Configured pool size in report | Maximum 25; minimum idle 5 (recorded test configuration) |
| Transactions per worker configuration | 50,000 |
| Worker configurations | 1, 5, 10, 20 |
| Transaction type | Deposit |
| Amount per transaction | ₹1.00 |
| Benchmark accounts | Four dedicated active accounts from `database/seed-data.sql` |
| Main transaction database | `banking_db` |
| Results database | `banking_performance_db` |

The runner is a Spring-managed service enabled with the `performance` profile. It resolves the four dedicated benchmark account IDs from their account numbers before submitting any benchmark work. It then executes the four worker configurations sequentially. Each task calls the application's `TransactionService.deposit(...)` method with a generated idempotency key.

## 3. Previously Recorded Benchmark Results

| Workers | Total Transactions | Successful | Failed | Execution Time (seconds) | TPS |
|---:|---:|---:|---:|---:|---:|
| 1 | 50,000 | 50,000 | 0 | 352.9441 | 141.67 |
| 5 | 50,000 | 50,000 | 0 | 106.6242 | 468.94 |
| 10 | 50,000 | 50,000 | 0 | 107.0408 | 467.11 |
| 20 | 50,000 | 50,000 | 0 | 112.1569 | 445.80 |

TPS is calculated as:

\[
\text{TPS} = \frac{\text{Successful transactions}}{\text{Execution time in seconds}}
\]

These are the previously recorded results included in the project documentation. No new benchmark was executed while preparing this report.

## 4. Overall Results

- Total transaction attempts represented across the four configurations: 200,000.
- Successful transactions reported: 200,000.
- Failed transactions reported: 0.
- Reported success rate: 100%.
- Highest recorded throughput: approximately 468.94 TPS.
- Best recorded worker configuration: 5 workers.

## 5. Analysis

The single-worker configuration recorded approximately 141.67 TPS. Increasing concurrency to five workers improved measured throughput to approximately 468.94 TPS. The ten-worker configuration was similar at approximately 467.11 TPS. The twenty-worker configuration recorded approximately 445.80 TPS.

For this recorded workload and environment, five workers provided the highest measured throughput. Adding more worker threads did not improve throughput. This observation does not identify a definitive bottleneck. More detailed profiling of SQL execution time, row-lock wait time, connection-pool utilization, CPU use, and thread scheduling would be needed to isolate the limiting factor.

## 6. Database Impact and Verification

**Important:** The two databases have different purposes:

- `banking_performance_db` stores rows in `performance_benchmark_results` (the summary metrics).
- `banking_db` receives the actual deposit operations through the normal `TransactionService` and stores the resulting account balances and transaction records.

The four dedicated benchmark accounts were checked after the recorded tests. The report's prior verification notes state that each account started at ₹100,000 and reached ₹150,100, including preliminary trials. Those balances include preliminary activity and must not be interpreted as the effect of only one 50,000-transaction configuration.

The benchmark runner uses the account numbers in `database/seed-data.sql`:

- `9100000000000001`
- `9100000000000002`
- `9100000000000003`
- `9100000000000004`

## 7. Safety and Repeatability Notes

- Run benchmarks only against a disposable/local test database with the dedicated benchmark accounts.
- The runner performs real deposit operations and changes account balances in `banking_db`.
- Do not run it against production or important customer balances.
- The performance profile uses port `8082` in `application-performance.properties`.
- `GET /api/performance/results` reads previously saved result rows.
- `GET /api/performance/status` reads the in-memory status of the currently running application process.
- `POST /api/performance/run` starts the benchmark asynchronously. Do not call this endpoint merely to view existing results.
- The report documents historical results and does not require a new benchmark execution.

## 8. SQL EXPLAIN Analysis

The following observations are retained from the earlier project report. Full plan output and query text should be captured alongside the SQL in `database/performance-queries.sql` if formal evidence is required.

### 8.1 Top 10 Accounts by Transaction Volume

Indexes noted in the reviewed plan:

- `customers.PRIMARY` on `customer_id`.
- `accounts.fk_account_customer` on `customer_id`.
- `transactions.fk_transaction_from` on `from_account_id`.
- `transactions.fk_transaction_to` on `to_account_id`.

The customer lookup used `const` access through the primary key, and the account lookup used `ref` access through the customer index. The transactions lookup used `ALL` access (a table scan) and MySQL reported range checking for each record. The source/destination `OR` join condition can make index selection more complex. The earlier report did not add another index because the reviewed dataset was small.

### 8.2 Daily Transaction Amount by Type

The reviewed plan used `ALL` access on the transaction table, estimated 19 rows, and used a temporary table and filesort for grouping and ordering. No additional index was introduced based on the small reviewed dataset.

### 8.3 Complete Transaction History for a Customer

The reviewed plan used range access through the `from_account_id` and `to_account_id` indexes. The source branch estimated 9 rows and the destination branch 14 rows; the derived result estimated 23 rows. A temporary table and filesort were used for the aggregation and ordering.

## 9. Conclusion

The recorded benchmark processed 50,000 deposits in each of four worker configurations, with no failures reported in those result rows. Five workers achieved the best recorded throughput at approximately 468.94 TPS. These values describe the tested local environment and deposit workload only; they are not a production capacity guarantee.
