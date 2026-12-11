
package com.banking.bankingtransactionsystem.controller;

import com.banking.bankingtransactionsystem.performance.PerformanceTestRunner;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicBoolean;

@RestController
@Profile("performance")
@RequestMapping("/api/performance")
public class PerformanceReportController {

    private final JdbcTemplate performanceJdbcTemplate;
    private final PerformanceTestRunner performanceTestRunner;

    private final AtomicBoolean benchmarkRunning =
            new AtomicBoolean(false);

    private volatile String benchmarkStatus = "IDLE";

    public PerformanceReportController(
            @Qualifier("performanceJdbcTemplate")
            JdbcTemplate performanceJdbcTemplate,
            PerformanceTestRunner performanceTestRunner) {

        this.performanceJdbcTemplate = performanceJdbcTemplate;
        this.performanceTestRunner = performanceTestRunner;
    }

    /**
     * Returns benchmark runs in the optional inclusive date range. The upper
     * bound is exclusive at the next day so every time on endDate is included.
     */
    @GetMapping("/results")
    public List<Map<String, Object>> getBenchmarkResults(
            @RequestParam(required = false) LocalDate startDate,
            @RequestParam(required = false) LocalDate endDate) {

        if (startDate != null && endDate != null && startDate.isAfter(endDate)) {
            throw new org.springframework.web.server.ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Start date must be on or before end date.");
        }

        LocalDateTime start = startDate == null ? null : startDate.atStartOfDay();
        LocalDateTime endExclusive = endDate == null
                ? null : endDate.plusDays(1).atStartOfDay();

        // Build only the predicates that are needed so the created_at index
        // can be used and no nullable timestamp parameters are sent to MySQL.
        StringBuilder sql = new StringBuilder("""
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
                WHERE 1 = 1
                """);
        List<Object> parameters = new java.util.ArrayList<>();

        if (start != null) {
            sql.append(" AND created_at >= ?");
            parameters.add(start);
        }
        if (endExclusive != null) {
            sql.append(" AND created_at < ?");
            parameters.add(endExclusive);
        }
        sql.append(" ORDER BY created_at DESC, worker_count ASC");

        return performanceJdbcTemplate.queryForList(
                sql.toString(), parameters.toArray());
    }

    @PostMapping("/run")
    public ResponseEntity<Map<String, String>> runBenchmarks() {

        if (!benchmarkRunning.compareAndSet(false, true)) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of(
                            "status", "RUNNING",
                            "message", "A benchmark is already running."
                    ));
        }

        benchmarkStatus = "RUNNING";

        CompletableFuture.runAsync(() -> {
            try {
                performanceTestRunner.runBenchmarks();
                benchmarkStatus = "COMPLETED";

            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
                benchmarkStatus = "FAILED";

            } catch (Exception exception) {
                exception.printStackTrace();
                benchmarkStatus = "FAILED";

            } finally {
                benchmarkRunning.set(false);
            }
        });

        return ResponseEntity.accepted()
                .body(Map.of(
                        "status", "STARTED",
                        "message", "Performance benchmark started."
                ));
    }

    @GetMapping("/status")
    public Map<String, String> getBenchmarkStatus() {

        return Map.of(
                "status", benchmarkStatus,
                "running", String.valueOf(benchmarkRunning.get())
        );
    }
}
