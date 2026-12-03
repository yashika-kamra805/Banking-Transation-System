
package com.banking.bankingtransactionsystem.controller;

import com.banking.bankingtransactionsystem.performance.PerformanceTestRunner;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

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

    @GetMapping("/results")
    public List<Map<String, Object>> getBenchmarkResults() {

        String sql = """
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
                ORDER BY created_at DESC, worker_count ASC
                """;

        return performanceJdbcTemplate.queryForList(sql);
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
