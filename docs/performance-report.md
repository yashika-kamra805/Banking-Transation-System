# Finora – Banking Transaction Processing System
# Performance Benchmark Report

## 1. Objective

Evaluate the transaction-processing performance of the banking application under different concurrency levels.

## 2. Test Configuration

| Parameter | Configuration |
|---|---|
| Programming language | Java 21 |
| Framework | Spring Boot 3.5.6 |
| Database | MySQL 8 |
| Connection pool | HikariCP |
| Maximum pool size | 25 |
| Minimum idle connections | 5 |
| Transactions per configuration | 50,000 |
| Worker configurations | 1, 5, 10, 20 |
| Transaction type | Deposit |
| Transaction amount | ₹1.00 |
| Performance results database | `banking_performance_db` |
| Main application database | `banking_db` |

**Database clarification:** `banking_performance_db` stores the benchmark result records. The benchmark transaction deposits in the recorded run were applied to the main application database, `banking_db`. The benchmark results database and the database receiving the simulated deposits serve different purposes.

## 3. Benchmark Results

| Workers | Total Transactions | Successful | Failed | Execution Time (seconds) | TPS |
|---:|---:|---:|---:|---:|---:|
| 1 | 50,000 | 50,000 | 0 | 352.9441 | 141.67 |
| 5 | 50,000 | 50,000 | 0 | 106.6242 | 468.94 |
| 10 | 50,000 | 50,000 | 0 | 107.0408 | 467.11 |
| 20 | 50,000 | 50,000 | 0 | 112.1569 | 445.80 |

TPS means transactions per second and is calculated as:

\[
\text{TPS} = \frac{\text{Successful transactions}}{\text{Execution time in seconds}}
\]

## 4. Overall Results

- Total transactions processed: 200,000
- Successful transactions: 200,000
- Failed transactions reported by the benchmark: 0
- Overall success rate: 100%
- Best throughput: approximately 468.94 transactions per second
- Best worker configuration: 5 workers

## 5. Performance Analysis

The single-worker configuration achieved approximately 141.67 TPS.

Increasing concurrency to five workers improved throughput to approximately 468.94 TPS.

The ten-worker configuration achieved similar throughput at approximately 467.11 TPS.

The twenty-worker configuration achieved approximately 445.80 TPS, showing that additional worker threads did not improve throughput in this test.

Five workers provided the best measured performance in this test environment. The results suggest that the workload reached a throughput limit beyond five workers; identifying the precise bottleneck would require additional measurements of database query execution, lock waits, connection-pool utilization, and thread scheduling.

## 6. Database Verification

The four dedicated benchmark accounts were checked after testing.

Each account started with ₹100,000 and received ₹50,100 in deposits, including the preliminary trials.

- Final balance per benchmark account: ₹150,100.
- The transaction records and account balances were checked using MySQL queries.

These balance figures include the preliminary trials and should not be interpreted as only the 50,000 transactions from one worker configuration.

## 7. Conclusion

The recorded performance benchmark processed 200,000 transactions across four worker configurations, with zero failures reported by the benchmark.

The best measured throughput was approximately 468.94 transactions per second using five worker threads.

Further investigation of database query execution, locking, connection-pool utilization, and thread scheduling may help identify performance limitations.

## 8. Important Notes

- These results represent the tested local development environment. They should not be treated as production capacity measurements.
- The benchmark used deposit operations and four dedicated accounts.
- Results may differ for transfers, withdrawals, different hardware, or production workloads.
- The report documents previously recorded results; it does not require another benchmark run.

## 9. SQL EXPLAIN Analysis

The following observations summarize the execution plans reviewed for three reporting queries. The report records the plans and observations; the exact SQL statements and full `EXPLAIN` output should be retained in `database/performance-queries.sql` or accompanying evidence if they are required for submission.

### 9.1 Report 1: Top 10 Accounts by Transaction Volume

**Indexes available:**

- `PRIMARY` on `customers.customer_id`
- `fk_account_customer` on `accounts.customer_id`
- `fk_transaction_from` on `transactions.from_account_id`
- `fk_transaction_to` on `transactions.to_account_id`

**Execution plan observations:**

- MySQL uses `const` access for the customer table through its primary key.
- MySQL uses `ref` access for the accounts table through `fk_account_customer`.
- The accounts lookup estimates 4 rows.
- The transactions table uses `ALL` access, indicating a full table scan.
- No single index is selected for the transactions table.
- MySQL reports `Range checked for each record (index map: 0xC)`.

**Conclusion:**

The customer and account lookups use their existing indexes. The transaction join uses an `OR` condition to match source and destination accounts, making index selection more complicated. The current dataset is small, so no additional index was introduced based on this execution plan. The query can be evaluated further with a larger dataset.

### 9.2 Report 3: Daily Transaction Amount by Transaction Type

**Execution plan observations:**

- MySQL uses `ALL` access, indicating a full table scan.
- No index is selected.
- Estimated rows: 19.
- Filtered: 100%.
- MySQL uses a temporary table and filesort for grouping and ordering.

**Conclusion:**

The query scans the transaction table to calculate daily transaction totals grouped by transaction type. The temporary table and filesort support the aggregation and ordering operations. Since the current dataset is small, no additional index was introduced based on this execution plan.

### 9.3 Report 5: Complete Transaction History for a Customer

**Indexes used:**

- `fk_transaction_from` on `from_account_id`
- `fk_transaction_to` on `to_account_id`

**Execution plan observations:**

- MySQL uses range access for both transaction-table branches.
- The source-account branch estimates 9 rows.
- The destination-account branch estimates 14 rows.
- The derived result estimates 23 rows.
- MySQL uses a temporary table and filesort for aggregation and ordering.

**Conclusion:**

The existing indexes support the source-account and destination-account lookups. The temporary table and filesort are associated with the aggregation and ranking operations. No additional index was introduced based on this execution plan.
