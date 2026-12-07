
package com.banking.bankingtransactionsystem.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Map;

@Repository
public class CustomerAnalyticsRepository {

    private final JdbcTemplate jdbcTemplate;

    public CustomerAnalyticsRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<Map<String, Object>> getMonthlyAnalytics(
            Long customerId, int year) {

        String sql = """
            SELECT
                MONTH(t.created_at) AS monthNumber,

                COALESCE(SUM(
                    CASE
                        WHEN t.transaction_type = 'DEPOSIT'
                        THEN t.amount ELSE 0
                    END
                ), 0) AS deposits,

                COALESCE(SUM(
                    CASE
                        WHEN t.transaction_type = 'WITHDRAWAL'
                        THEN t.amount ELSE 0
                    END
                ), 0) AS withdrawals,

                COALESCE(SUM(
                    CASE
                        WHEN t.transaction_type = 'TRANSFER'
                        THEN t.amount ELSE 0
                    END
                ), 0) AS transfers,

                COUNT(*) AS transactionCount

            FROM transactions t

            JOIN accounts a ON (
                (t.transaction_type = 'DEPOSIT'
                    AND t.to_account_id = a.account_id)
                OR
                (t.transaction_type IN ('WITHDRAWAL', 'TRANSFER')
                    AND t.from_account_id = a.account_id)
            )

            WHERE a.customer_id = ?
              AND t.status = 'SUCCESS'
              AND YEAR(t.created_at) = ?

            GROUP BY MONTH(t.created_at)
            ORDER BY MONTH(t.created_at)
            """;

        return jdbcTemplate.queryForList(sql, customerId, year);
    }
}
