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

    // These account numbers are defined in database/seed-data.sql.
    // Resolve generated account IDs at runtime instead of assuming IDs 5-8.
    private static final List<String> BENCHMARK_ACCOUNT_NUMBERS = List.of(
            "9100000000000001",
            "9100000000000002",
            "9100000000000003",
            "9100000000000004"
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

        // Resolve the dedicated benchmark accounts before submitting any work.
        List<Long> benchmarkAccountIds = findBenchmarkAccountIds();

        String runId = UUID.randomUUID().toString().substring(0, 8);

        System.out.println("======================================");
        System.out.println("Starting Banking Performance Benchmark");
        System.out.println("Run ID: " + runId);
        System.out.println("Total transactions per configuration: "
                + TOTAL_TRANSACTIONS);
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
                Collections.nCopies(BENCHMARK_ACCOUNT_NUMBERS.size(), "?")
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
                            + ". Run database/seed-data.sql and verify that "
                            + "the four benchmark account numbers exist and "
                            + "are ACTIVE. No benchmark transactions were started."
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

                int end = Math.min(start + batchSize, TOTAL_TRANSACTIONS);

                for (int i = start; i < end; i++) {

                    final int transactionNumber = i;

                    Callable<Boolean> task = () -> {
                        try {
                            long accountId = benchmarkAccountIds.get(
                                    transactionNumber % benchmarkAccountIds.size()
                            );

                            transactionService.deposit(
                                    accountId,
                                    new BigDecimal("1.00"),
                                    "Performance benchmark deposit",
                                    "PERF-" + workerCount + "-"
                                            + runId + "-"
                                            + transactionNumber
                            );

                            return true;

                        } catch (Exception exception) {
                            System.err.println(
                                    "Transaction failed: "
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
                            "Benchmark task failed: " + exception.getCause()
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

        double throughput =
                durationSeconds > 0
                        ? successCount / durationSeconds
                        : 0;

        System.out.println("--------------------------------------");
        System.out.println("Workers: " + workerCount);
        System.out.println("Total: " + TOTAL_TRANSACTIONS);
        System.out.println("Successful: " + successCount);
        System.out.println("Failed: " + failedCount);
        System.out.println("Duration: " + durationSeconds + " seconds");
        System.out.println("Throughput: " + throughput + " TPS");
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
                "Benchmark result saved for " + workerCount + " workers."
        );
    }
}
