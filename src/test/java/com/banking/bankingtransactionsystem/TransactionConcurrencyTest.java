package com.banking.bankingtransactionsystem;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.mail.javamail.JavaMailSender;
import com.banking.bankingtransactionsystem.exception.InsufficientBalanceException;
import com.banking.bankingtransactionsystem.service.TransactionService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;

import java.math.BigDecimal;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class TransactionConcurrencyTest {
    @MockitoBean
    private JavaMailSender javaMailSender;

    private static final int REPETITIONS = 10;
    private static final BigDecimal OPENING_BALANCE = new BigDecimal("10000.00");
    private static final BigDecimal WITHDRAWAL_A = new BigDecimal("7000.00");
    private static final BigDecimal WITHDRAWAL_B = new BigDecimal("5000.00");

    @Autowired
    private TransactionService transactionService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void onlyOneWithdrawalShouldSucceedAcrossRepeatedConcurrentRuns()
            throws Exception {

        // Create isolated test data instead of modifying a real banking account.
        Long customerId = createTestCustomer();
        Long accountId = null;
        List<String> idempotencyKeys = new ArrayList<>();

        try {
            final Long testAccountId = createTestAccount(customerId);
            accountId = testAccountId;

            for (int round = 1; round <= REPETITIONS; round++) {
                final int currentRound = round;
                String keyA = "CONCURRENCY-A-" + UUID.randomUUID();
                String keyB = "CONCURRENCY-B-" + UUID.randomUUID();
                idempotencyKeys.add(keyA);
                idempotencyKeys.add(keyB);

                // Reset only the isolated test account before each round.
                jdbcTemplate.update(
                        "UPDATE accounts SET balance = ? WHERE account_id = ?",
                        OPENING_BALANCE, testAccountId
                );

                CountDownLatch ready = new CountDownLatch(2);
                CountDownLatch start = new CountDownLatch(1);
                ExecutorService executor = Executors.newFixedThreadPool(2);

                try {
                    Future<Boolean> withdrawalA = executor.submit(() -> {
                        ready.countDown();
                        if (!start.await(10, TimeUnit.SECONDS)) {
                            throw new IllegalStateException("Start signal timed out");
                        }
                        return attemptWithdrawal(
                                testAccountId, WITHDRAWAL_A,
                                "Concurrency test round " + currentRound + " withdrawal A",
                                keyA
                        );
                    });

                    Future<Boolean> withdrawalB = executor.submit(() -> {
                        ready.countDown();
                        if (!start.await(10, TimeUnit.SECONDS)) {
                            throw new IllegalStateException("Start signal timed out");
                        }
                        return attemptWithdrawal(
                                testAccountId, WITHDRAWAL_B,
                                "Concurrency test round " + currentRound + " withdrawal B",
                                keyB
                        );
                    });

                    assertTrue(ready.await(10, TimeUnit.SECONDS),
                            "Both withdrawal workers should be ready");
                    start.countDown();

                    boolean resultA = withdrawalA.get(30, TimeUnit.SECONDS);
                    boolean resultB = withdrawalB.get(30, TimeUnit.SECONDS);

                    int successfulWithdrawals =
                            (resultA ? 1 : 0) + (resultB ? 1 : 0);

                    assertEquals(1, successfulWithdrawals,
                            "Exactly one withdrawal must succeed in round " + round);

                    BigDecimal finalBalance = jdbcTemplate.queryForObject(
                            "SELECT balance FROM accounts WHERE account_id = ?",
                            BigDecimal.class,
                            testAccountId
                    );
                    assertNotNull(finalBalance,
                            "Test account must still exist in round " + round);
                    assertTrue(finalBalance.compareTo(BigDecimal.ZERO) >= 0,
                            "Balance must never be negative in round " + round);
                    assertTrue(
                            finalBalance.compareTo(new BigDecimal("3000.00")) == 0
                                    || finalBalance.compareTo(new BigDecimal("5000.00")) == 0,
                            "Final balance must be 3000 or 5000 in round " + round
                    );

                    Integer successfulRows = jdbcTemplate.queryForObject(
                            "SELECT COUNT(*) FROM transactions "
                                    + "WHERE idempotency_key IN (?, ?) AND status = 'SUCCESS'",
                            Integer.class,
                            keyA, keyB
                    );
                    assertEquals(1, successfulRows,
                            "Exactly one successful transaction row must exist in round " + round);

                } finally {
                    executor.shutdownNow();
                    assertTrue(executor.awaitTermination(10, TimeUnit.SECONDS),
                            "Withdrawal workers should terminate");
                }
            }
        } finally {
            // Remove test-created successful transactions and their audit rows.
            // Failed-attempt records are intentionally retained as failure evidence.
            if (!idempotencyKeys.isEmpty()) {
                List<Long> transactionIds = jdbcTemplate.query(
                        "SELECT transaction_id FROM transactions WHERE idempotency_key IN ("
                                + placeholders(idempotencyKeys.size()) + ")",
                        (rs, rowNum) -> rs.getLong("transaction_id"),
                        idempotencyKeys.toArray()
                );

                if (!transactionIds.isEmpty()) {
                    String transactionPlaceholders = placeholders(transactionIds.size());
                    jdbcTemplate.update(
                            "DELETE FROM transaction_audit WHERE transaction_id IN ("
                                    + transactionPlaceholders + ")",
                            transactionIds.toArray()
                    );
                }

                jdbcTemplate.update(
                        "DELETE FROM transactions WHERE idempotency_key IN ("
                                + placeholders(idempotencyKeys.size()) + ")",
                        idempotencyKeys.toArray()
                );

                jdbcTemplate.update(
                        "DELETE FROM idempotency_key_locks WHERE idempotency_key IN ("
                                + placeholders(idempotencyKeys.size()) + ")",
                        idempotencyKeys.toArray()
                );
            }

            if (accountId != null) {
                jdbcTemplate.update(
                        "DELETE FROM accounts WHERE account_id = ?", accountId
                );
            }
            jdbcTemplate.update(
                    "DELETE FROM customers WHERE customer_id = ?", customerId
            );
        }
    }

    private boolean attemptWithdrawal(
            Long accountId,
            BigDecimal amount,
            String description,
            String idempotencyKey) {
        try {
            transactionService.withdraw(
                    accountId, amount, description, idempotencyKey
            );
            return true;
        } catch (InsufficientBalanceException expected) {
            return false;
        }
    }

    private Long createTestCustomer() {
        String email = "concurrency-test-" + UUID.randomUUID() + "@example.test";
        KeyHolder keyHolder = new GeneratedKeyHolder();

        jdbcTemplate.update(connection -> {
            PreparedStatement statement = connection.prepareStatement(
                    "INSERT INTO customers (full_name, email) VALUES (?, ?)",
                    Statement.RETURN_GENERATED_KEYS
            );
            statement.setString(1, "Concurrency Test Customer");
            statement.setString(2, email);
            return statement;
        }, keyHolder);

        Number key = keyHolder.getKey();
        assertNotNull(key, "Customer ID should be generated");
        return key.longValue();
    }

    private Long createTestAccount(Long customerId) {
        String accountNumber = "CT" + UUID.randomUUID().toString().replace("-", "")
                .substring(0, 20);
        KeyHolder keyHolder = new GeneratedKeyHolder();

        jdbcTemplate.update(connection -> {
            PreparedStatement statement = connection.prepareStatement(
                    "INSERT INTO accounts "
                            + "(customer_id, account_number, account_type, balance, status) "
                            + "VALUES (?, ?, 'SAVINGS', ?, 'ACTIVE')",
                    Statement.RETURN_GENERATED_KEYS
            );
            statement.setLong(1, customerId);
            statement.setString(2, accountNumber);
            statement.setBigDecimal(3, OPENING_BALANCE);
            return statement;
        }, keyHolder);

        Number key = keyHolder.getKey();
        assertNotNull(key, "Account ID should be generated");
        return key.longValue();
    }

    private String placeholders(int count) {
        return String.join(",", java.util.Collections.nCopies(count, "?"));
    }
}
