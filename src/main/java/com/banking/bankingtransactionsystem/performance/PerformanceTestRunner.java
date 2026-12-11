
package com.banking.bankingtransactionsystem.performance;

import com.banking.bankingtransactionsystem.service.TransactionService;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

@Service
@Profile("performance")
public class PerformanceTestRunner {

    private static final int TOTAL_TRANSACTIONS = 50_000;

    private static final int[] WORKER_COUNTS = {1, 5, 10, 20};

    // 1 out of every 50 transactions will be intentionally rejected.
    private static final int FAILURE_INTERVAL = 50;

    private static final BigDecimal SUCCESS_AMOUNT =
            new BigDecimal("1.00");

    // TransactionService rejects amounts less than or equal to zero.
    private static final BigDecimal INVALID_AMOUNT =
            BigDecimal.ZERO;

    // Dedicated benchmark accounts from seed-data.sql.
    private static final List<String> BENCHMARK_ACCOUNT_NUMBERS = List.of(
            "4379813737220732",
            "0723493934696148",
            "1334454358546168",
            "1157481907002006"
    );

    private final TransactionService transactionService;
    private final JdbcTemplate mainJdbcTemplate;
    private final JdbcTemplate performanceJdbcTemplate;

    public PerformanceTestRunner(
            TransactionService transactionService,
            @Qualifier("jdbcTemplate") JdbcTemplate mainJdbcTemplate,
            @Qualifier("performanceJdbcTemplate")
            JdbcTemplate performanceJdbcTemplate) {

        this.transactionService = transactionService;
        this.mainJdbcTemplate = mainJdbcTemplate;
        this.performanceJdbcTemplate = performanceJdbcTemplate;
    }

    public void runBenchmarks() throws InterruptedException {

        List<Long> benchmarkAccountIds = findBenchmarkAccountIds();

        String runId = UUID.randomUUID()
                .toString()
                .substring(0, 8);

        System.out.println("======================================");
        System.out.println("Starting Banking Performance Benchmark");
        System.out.println("Run ID: " + runId);
        System.out.println("Total transactions per configuration: "
                + TOTAL_TRANSACTIONS);
        System.out.println("Expected rejected transactions: "
                + (TOTAL_TRANSACTIONS / FAILURE_INTERVAL));
        System.out.println("Benchmark account IDs: " + benchmarkAccountIds);
        System.out.println("======================================");

        for (int workerCount : WORKER_COUNTS) {
            runBenchmark(workerCount, runId, benchmarkAccountIds);
        }

        System.out.println("All performance benchmarks completed.");
    }

    private List<Long> findBenchmarkAccountIds() {

        String placeholders = String.join(
                ",",
                Collections.nCopies(
                        BENCHMARK_ACCOUNT_NUMBERS.size(), "?")
        );

        String sql = """
                SELECT account_id
                FROM accounts
                WHERE account_number IN (%s)
                  AND status = 'ACTIVE'
                ORDER BY account_number
                """.formatted(placeholders);

        List<Long> accountIds = mainJdbcTemplate.queryForList(
                sql,
                Long.class,
                BENCHMARK_ACCOUNT_NUMBERS.toArray()
        );

        if (accountIds.size() != BENCHMARK_ACCOUNT_NUMBERS.size()) {
            throw new IllegalStateException(
                    "Expected " + BENCHMARK_ACCOUNT_NUMBERS.size()
                            + " active benchmark accounts, but found "
                            + accountIds.size()
                            + ". Verify database/seed-data.sql. "
                            + "No benchmark transactions were started."
            );
        }

        return List.copyOf(accountIds);
    }

    private void runBenchmark(
            int workerCount,
            String runId,
            List<Long> benchmarkAccountIds) throws InterruptedException {

        System.out.println(
                "Starting benchmark with " + workerCount + " workers..."
        );

        long startTime = System.nanoTime();

        int successCount = 0;
        int failedCount = 0;

        ExecutorService executor =
                Executors.newFixedThreadPool(workerCount);

        List<Future<Boolean>> futures = new ArrayList<>();

        try {
            int batchSize = workerCount * 100;

            for (int start = 0;
                 start < TOTAL_TRANSACTIONS;
                 start += batchSize) {

                int end = Math.min(
                        start + batchSize,
                        TOTAL_TRANSACTIONS
                );

                for (int i = start; i < end; i++) {

                    final int transactionNumber = i;

                    Callable<Boolean> task = () -> {

                        long accountId = benchmarkAccountIds.get(
                                transactionNumber % benchmarkAccountIds.size()
                        );

                        boolean shouldFail =
                                (transactionNumber + 1) % FAILURE_INTERVAL == 0;

                        BigDecimal amount = shouldFail
                                ? INVALID_AMOUNT
                                : SUCCESS_AMOUNT;

                        String idempotencyKey =
                                "PERF-" + workerCount + "-"
                                        + runId + "-"
                                        + transactionNumber;

                        try {
                            transactionService.deposit(
                                    accountId,
                                    amount,
                                    shouldFail
                                            ? "Performance test - intentional invalid amount"
                                            : "Performance benchmark deposit",
                                    idempotencyKey
                            );

                            return true;

                        } catch (Exception exception) {

                            System.err.println(
                                    "Benchmark transaction rejected. Number: "
                                            + transactionNumber
                                            + ", Reason: "
                                            + exception.getMessage()
                            );

                            return false;
                        }
                    };

                    futures.add(executor.submit(task));
                }
            }

            for (Future<Boolean> future : futures) {

                try {
                    if (future.get()) {
                        successCount++;
                    } else {
                        failedCount++;
                    }

                } catch (ExecutionException exception) {

                    failedCount++;

                    System.err.println(
                            "Benchmark task failed: "
                                    + exception.getCause()
                    );
                }
            }

        } finally {

            executor.shutdown();

            if (!executor.awaitTermination(60, TimeUnit.SECONDS)) {
                executor.shutdownNow();
            }
        }

        long endTime = System.nanoTime();

        double durationSeconds =
                (endTime - startTime) / 1_000_000_000.0;

        // Successful TPS: completed successful deposits per second.
        double throughput =
                durationSeconds > 0
                        ? successCount / durationSeconds
                        : 0;

        System.out.println("--------------------------------------");
        System.out.println("Workers: " + workerCount);
        System.out.println("Total attempted: "
                + TOTAL_TRANSACTIONS);
        System.out.println("Successful: " + successCount);
        System.out.println("Failed/Rejected: " + failedCount);
        System.out.println("Duration: " + durationSeconds + " seconds");
        System.out.println("Successful TPS: " + throughput);
        System.out.println("--------------------------------------");

        saveBenchmarkResult(
                "Deposit Benchmark " + runId,
                workerCount,
                successCount,
                failedCount,
                durationSeconds,
                throughput
        );
    }

    private void saveBenchmarkResult(
            String benchmarkName,
            int workerCount,
            int successCount,
            int failedCount,
            double durationSeconds,
            double throughput) {

        String sql = """
                INSERT INTO performance_benchmark_results
                (
                    benchmark_name,
                    worker_count,
                    total_transactions,
                    success_count,
                    failed_count,
                    duration_seconds,
                    throughput_tps
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """;

        performanceJdbcTemplate.update(
                sql,
                benchmarkName,
                workerCount,
                TOTAL_TRANSACTIONS,
                successCount,
                failedCount,
                durationSeconds,
                throughput
        );

        System.out.println(
                "Benchmark result saved for "
                        + workerCount + " workers."
        );
    }
}
