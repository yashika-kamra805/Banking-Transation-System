
package com.banking.bankingtransactionsystem.controller;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@Profile("performance")
@RequestMapping("/api/performance")
public class PerformanceReportController {

    private final JdbcTemplate performanceJdbcTemplate;

    public PerformanceReportController(
            @Qualifier("performanceJdbcTemplate")
            JdbcTemplate performanceJdbcTemplate) {
        this.performanceJdbcTemplate = performanceJdbcTemplate;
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
                ORDER BY worker_count
                """;

        return performanceJdbcTemplate.queryForList(sql);
    }
}
