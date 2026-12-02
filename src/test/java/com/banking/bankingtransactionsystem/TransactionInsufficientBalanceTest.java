package com.banking.bankingtransactionsystem;

import com.banking.bankingtransactionsystem.exception.InsufficientBalanceException;
import com.banking.bankingtransactionsystem.service.TransactionService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import java.math.BigDecimal;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class TransactionInsufficientBalanceTest {

    @Autowired
    private TransactionService transactionService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void withdrawalWithInsufficientBalanceShouldNotChangeBalance() {

        Long accountId = 4L;

        BigDecimal originalBalance = jdbcTemplate.queryForObject(
                "SELECT balance FROM accounts WHERE account_id = ?",
                BigDecimal.class,
                accountId
        );

        String testKey = "INSUFFICIENT-TEST-" + UUID.randomUUID();

        Long previousMaxFailedId = jdbcTemplate.queryForObject(
                "SELECT COALESCE(MAX(failed_id), 0) FROM failed_transactions",
                Long.class
        );

        Long newFailedId = null;

        try {
            jdbcTemplate.update(
                    "UPDATE accounts SET balance = ? WHERE account_id = ?",
                    new BigDecimal("100.00"),
                    accountId
            );

            assertThrows(
                    InsufficientBalanceException.class,
                    () -> transactionService.withdraw(
                            accountId,
                            new BigDecimal("150.00"),
                            "Insufficient balance test",
                            testKey
                    )
            );

            newFailedId = jdbcTemplate.queryForObject(
                    """
                    SELECT MAX(failed_id)
                    FROM failed_transactions
                    WHERE failed_id > ?
                    AND error_message = ?
                    """,
                    Long.class,
                    previousMaxFailedId,
                    "Insufficient account balance"
            );

            assertTrue(
                    newFailedId != null,
                    "A failed transaction record should be created"
            );

            BigDecimal finalBalance = jdbcTemplate.queryForObject(
                    "SELECT balance FROM accounts WHERE account_id = ?",
                    BigDecimal.class,
                    accountId
            );

            assertEquals(
                    0,
                    finalBalance.compareTo(new BigDecimal("100.00")),
                    "Balance should remain unchanged"
            );

        } finally {
            if (newFailedId != null) {
                jdbcTemplate.update(
                        "DELETE FROM failed_transactions WHERE failed_id = ?",
                        newFailedId
                );
            }

            jdbcTemplate.update(
                    "UPDATE accounts SET balance = ? WHERE account_id = ?",
                    originalBalance,
                    accountId
            );
        }
    }
}
