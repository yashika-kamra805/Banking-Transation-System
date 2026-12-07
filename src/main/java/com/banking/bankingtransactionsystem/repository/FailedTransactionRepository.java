
package com.banking.bankingtransactionsystem.repository;

import com.banking.bankingtransactionsystem.model.FailedTransaction;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.util.List;

@Repository
public class FailedTransactionRepository {

    private final JdbcTemplate jdbcTemplate;

    public FailedTransactionRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    private final RowMapper<FailedTransaction> rowMapper =
            (rs, rowNum) -> {
                FailedTransaction failed = new FailedTransaction();

                failed.setFailedId(rs.getLong("failed_id"));

                long transactionId = rs.getLong("transaction_id");
                failed.setTransactionId(
                        rs.wasNull() ? null : transactionId
                );

                long accountId = rs.getLong("account_id");
                failed.setAccountId(
                        rs.wasNull() ? null : accountId
                );

                failed.setTransactionType(
                        rs.getString("transaction_type")
                );

                failed.setAmount(rs.getBigDecimal("amount"));
                failed.setErrorMessage(rs.getString("error_message"));
                failed.setOutcome(rs.getString("outcome"));

                Timestamp timestamp = rs.getTimestamp("attempted_at");

                if (timestamp != null) {
                    failed.setAttemptedAt(
                            timestamp.toLocalDateTime()
                    );
                }

                return failed;
            };

    public void saveFailedTransaction(
            Long transactionId,
            Long accountId,
            String transactionType,
            java.math.BigDecimal amount,
            String errorMessage,
            String outcome) {

        String sql = """
                INSERT INTO failed_transactions
                (transaction_id, account_id, transaction_type,
                 amount, error_message, outcome)
                VALUES (?, ?, ?, ?, ?, ?)
                """;

        jdbcTemplate.update(
                sql,
                transactionId,
                accountId,
                transactionType,
                amount,
                errorMessage,
                outcome
        );
    }

    public List<FailedTransaction> findAll() {
        String sql = """
                SELECT *
                FROM failed_transactions
                ORDER BY attempted_at DESC
                """;

        return jdbcTemplate.query(sql, rowMapper);
    }

    public List<FailedTransaction> findByTransactionId(
            Long transactionId) {

        String sql = """
                SELECT *
                FROM failed_transactions
                WHERE transaction_id = ?
                ORDER BY attempted_at DESC
                """;

        return jdbcTemplate.query(sql, rowMapper, transactionId);
    }

    public List<FailedTransaction> findByAccountId(Long accountId) {

        String sql = """
                SELECT *
                FROM failed_transactions
                WHERE account_id = ?
                ORDER BY attempted_at DESC
                """;

        return jdbcTemplate.query(sql, rowMapper, accountId);
    }
}
