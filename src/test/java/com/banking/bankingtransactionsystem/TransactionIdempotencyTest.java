package com.banking.bankingtransactionsystem;

import com.banking.bankingtransactionsystem.model.Transaction;
import com.banking.bankingtransactionsystem.service.TransactionService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import java.math.BigDecimal;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

@SpringBootTest
class TransactionIdempotencyTest {

    @Autowired
    private TransactionService transactionService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void duplicateDepositShouldNotCreditAccountTwice() {

        Long accountId = 4L;

        BigDecimal originalBalance = jdbcTemplate.queryForObject(
                "SELECT balance FROM accounts WHERE account_id = ?",
                BigDecimal.class,
                accountId
        );

        String idempotencyKey = "IDEMPOTENCY-TEST-" + UUID.randomUUID();

        try {
            Transaction first = transactionService.deposit(
                    accountId,
                    new BigDecimal("100"),
                    "Idempotency test",
                    idempotencyKey
            );

            Transaction second = transactionService.deposit(
                    accountId,
                    new BigDecimal("100"),
                    "Idempotency test",
                    idempotencyKey
            );

            BigDecimal finalBalance = jdbcTemplate.queryForObject(
                    "SELECT balance FROM accounts WHERE account_id = ?",
                    BigDecimal.class,
                    accountId
            );

            assertEquals(
                    first.getTransactionId(),
                    second.getTransactionId(),
                    "Duplicate request should return the original transaction"
            );

            assertEquals(
                    0,
                    finalBalance.compareTo(
                            originalBalance.add(new BigDecimal("100"))
                    ),
                    "Account should be credited only once"
            );

        } finally {
            jdbcTemplate.update(
                    "DELETE FROM transaction_audit WHERE transaction_id IN " +
                            "(SELECT transaction_id FROM transactions WHERE idempotency_key = ?)",
                    idempotencyKey
            );

            jdbcTemplate.update(
                    "DELETE FROM transactions WHERE idempotency_key = ?",
                    idempotencyKey
            );

            jdbcTemplate.update(
                    "UPDATE accounts SET balance = ? WHERE account_id = ?",
                    originalBalance,
                    accountId
            );
        }
    }
}
