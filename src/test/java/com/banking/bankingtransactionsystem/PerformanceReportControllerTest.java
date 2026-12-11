package com.banking.bankingtransactionsystem.controller;

import com.banking.bankingtransactionsystem.performance.PerformanceTestRunner;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import org.mockito.ArgumentCaptor;

/** Unit tests for optional inclusive date filtering on benchmark history. */
@ExtendWith(MockitoExtension.class)
class PerformanceReportControllerTest {

    @Mock private JdbcTemplate performanceJdbcTemplate;
    @Mock private PerformanceTestRunner performanceTestRunner;

    @Test
    void resultsWithoutDatesShouldReturnAllRows() {
        List<Map<String, Object>> expected = List.of(Map.of("worker_count", 5));
        when(performanceJdbcTemplate.queryForList(anyString(), any(Object[].class)))
                .thenReturn(expected);
        PerformanceReportController controller =
                new PerformanceReportController(performanceJdbcTemplate, performanceTestRunner);

        assertEquals(expected, controller.getBenchmarkResults(null, null));
    }


    @Test
    void resultsShouldUseInclusiveStartAndEndDates() {
        when(performanceJdbcTemplate.queryForList(anyString(), any(Object[].class)))
                .thenReturn(List.of());
        PerformanceReportController controller =
                new PerformanceReportController(performanceJdbcTemplate, performanceTestRunner);

        controller.getBenchmarkResults(
                LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 10));

        ArgumentCaptor<Object[]> parameters = ArgumentCaptor.forClass(Object[].class);
        verify(performanceJdbcTemplate).queryForList(anyString(), parameters.capture());
        Object[] values = parameters.getValue();
        assertEquals(2, values.length);
        assertEquals(LocalDateTime.of(2026, 12, 1, 0, 0), values[0]);
        // The exclusive upper bound includes every time on the selected end date.
        assertEquals(LocalDateTime.of(2026, 12, 11, 0, 0), values[1]);
    }

    @Test
    void resultsShouldRejectStartDateAfterEndDate() {
        PerformanceReportController controller =
                new PerformanceReportController(performanceJdbcTemplate, performanceTestRunner);

        assertThrows(ResponseStatusException.class,
                () -> controller.getBenchmarkResults(
                        LocalDate.of(2026, 12, 12), LocalDate.of(2026, 12, 11)));
        verifyNoInteractions(performanceJdbcTemplate);
    }
}
