# Finora – Performance Benchmark Report

## 1. Purpose

This report documents the current benchmark configuration implemented in `PerformanceTestRunner` and the date-filter behavior implemented by `PerformanceReportController` and the Admin Dashboard.

No new benchmark was executed while preparing this documentation. Measured durations and throughput must be read from the rows stored in `banking_performance_db.performance_benchmark_results`.

## 2. Current Benchmark Configuration

| Parameter | Current implementation |
|---|---|
| Language | Java 21 |
| Framework | Spring Boot 3.5.6 |
| Database | MySQL 8 |
| Worker configurations | 1, 5, 10, 20 |
| Attempts per configuration | 50,000 |
| Transaction service | `TransactionService.deposit(...)` |
| Successful request amount | ₹1.00 |
| Intentional rejection amount | ₹0.00 |
| Intentional rejection frequency | Every 50th attempt |
| Benchmark accounts | Four dedicated active accounts |
| Results database | `banking_performance_db` |
| Results table | `performance_benchmark_results` |
| Performance API port | 8082 |

The runner processes each worker configuration sequentially. For every configuration it creates 50,000 requests. Every 50th request uses a zero amount, which is intentionally invalid because transaction amounts must be positive.

For a configuration where all expected outcomes occur and no unexpected errors happen:

- Total attempts: 50,000.
- Planned successful deposits: 49,000.
- Planned intentionally rejected requests: 1,000.

These are expected counts derived from the source configuration, not measured results. Unexpected failures can change the actual counts.

## 3. Benchmark Accounts

The runner expects these four active account numbers. The same values are inserted by `database/seed-data.sql`.

| Account number |
|---|
| `4379813737220732` |
| `0723493934696148` |
| `1334454358546168` |
| `1157481907002006` |

The runner verifies that all four accounts exist and are active before submitting benchmark transactions. If the expected accounts are not found, it stops before starting the benchmark work.

## 4. Metrics Saved

One summary row is saved for each worker configuration.

| Column | Meaning |
|---|---|
| `benchmark_name` | Name identifying the benchmark run. |
| `worker_count` | Number of worker threads used. |
| `total_transactions` | Total attempts submitted for that configuration. |
| `success_count` | Successful deposit operations. |
| `failed_count` | Rejected or failed attempts. |
| `duration_seconds` | Measured elapsed execution time in seconds. |
| `throughput_tps` | Successful transactions per second. |
| `created_at` | Timestamp when the result row was saved. |

The runner calculates throughput as:

\[
\text{Successful TPS} = \frac{\text{success count}}{\text{duration in seconds}}
\]

Do not substitute the expected count of 49,000 for the actual `success_count`. Use the stored row values when reporting measured performance.

## 5. Performance Results API

The optional `performance` Spring profile exposes:

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/performance/results` | Read saved benchmark rows. |
| POST | `/api/performance/run` | Start a benchmark asynchronously. |
| GET | `/api/performance/status` | Read the current process status. |

The API runs on port `8082` when the `performance` profile is active.

### Date filtering

`GET /api/performance/results` supports two optional query parameters:

```http
GET /api/performance/results?startDate=2026-12-01&endDate=2026-12-11
```

| Parameter | Behavior |
|---|---|
| `startDate` | Inclusive lower date bound, converted to midnight at the start of that date. |
| `endDate` | Inclusive upper date bound. The backend converts it to midnight on the following day and uses an exclusive comparison. |
| Both omitted | Returns all saved benchmark rows. |
| Start after end | Returns HTTP 400 Bad Request. |

The controller builds only the SQL predicates required by the supplied dates and orders the results by `created_at DESC, worker_count ASC`. The `created_at` index in `schema.sql` supports date-range filtering.

Examples:

```http
GET /api/performance/results
GET /api/performance/results?startDate=2026-12-01
GET /api/performance/results?endDate=2026-12-11
GET /api/performance/results?startDate=2026-12-01&endDate=2026-12-11
```

The Admin Dashboard's Performance Metrics page provides From date, To date, and Clear dates controls. It sends the selected range to the API and refreshes the displayed result set, summary metrics, and charts.

## 6. Running the Performance Profile

On Windows:

```cmd
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=performance"
```

With Maven installed:

```bash
mvn spring-boot:run -Dspring-boot.run.profiles=performance
```

The main banking backend is normally run on port `8080`; the performance profile uses port `8082`. The frontend Vite proxy routes `/api/performance` to the performance backend.

Use the GET results endpoint to view saved data. Do not call the POST run endpoint just to refresh or view existing results.

## 7. Database Impact and Safety

The benchmark's deposit requests go through the normal `TransactionService` and update account balances and transaction records in `banking_db`. Only the benchmark summary rows are stored in `banking_performance_db`.

**Run the benchmark only against an isolated local/test database. Do not run it against production or real customer balances.** The runner performs real database writes; it is not a read-only simulation.

## 8. Reporting Results

After a benchmark run, retrieve the saved rows:

```sql
USE banking_performance_db;

SELECT
    benchmark_name,
    worker_count,
    total_transactions,
    success_count,
    failed_count,
    duration_seconds,
    throughput_tps,
    created_at
FROM performance_benchmark_results
ORDER BY created_at DESC, worker_count ASC;
```

For a selected date range, use the equivalent SQL predicate:

```sql
SELECT
    benchmark_name,
    worker_count,
    total_transactions,
    success_count,
    failed_count,
    duration_seconds,
    throughput_tps,
    created_at
FROM performance_benchmark_results
WHERE created_at >= '2026-12-01 00:00:00'
  AND created_at <  '2026-12-12 00:00:00'
ORDER BY created_at DESC, worker_count ASC;
```

Replace the sample dates with the actual reporting range. The exclusive next-day upper bound includes all timestamps on the selected end date.

## 9. Conclusion

The current implementation measures 50,000 deposit attempts for each of four worker configurations and intentionally rejects every 50th request by using a zero amount. The report UI can filter stored results by execution date. Actual throughput and execution-time conclusions must be based on measured rows in `performance_benchmark_results`; no historical figures are asserted in this report.
