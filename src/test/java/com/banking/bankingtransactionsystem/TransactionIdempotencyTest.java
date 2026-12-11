package com.banking.bankingtransactionsystem;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.mail.javamail.JavaMailSender;
import com.banking.bankingtransactionsystem.model.Transaction;
import com.banking.bankingtransactionsystem.service.TransactionService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import java.math.BigDecimal;
import java.util.UUID;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
class TransactionIdempotencyTest {
    @MockitoBean
    private JavaMailSender javaMailSender;

    @Autowired
    private TransactionService transactionService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void duplicateDepositShouldNotCreditAccountTwice() throws Exception {

        String uniqueId = UUID.randomUUID().toString();
        String email = "idempotency-" + uniqueId + "@test.com";
        String accountNumber = "IDEM-" +
                uniqueId.replace("-", "").substring(0, 20);
        String idempotencyKey = "IDEMPOTENCY-TEST-" + uniqueId;

        Long customerId = null;
        Long accountId = null;

        ExecutorService executor = Executors.newFixedThreadPool(2);

        try {
            // 1. Create temporary customer
            jdbcTemplate.update(
                    "INSERT INTO customers (full_name, email) VALUES (?, ?)",
                    "Idempotency Test Customer",
                    email
            );

            customerId = jdbcTemplate.queryForObject(
                    "SELECT customer_id FROM customers WHERE email = ?",
                    Long.class,
                    email
            );

            // 2. Create temporary account with ₹1,000
            jdbcTemplate.update(
                    "INSERT INTO accounts " +
                            "(customer_id, account_number, account_type, balance, status) " +
                            "VALUES (?, ?, ?, ?, ?)",
                    customerId,
                    accountNumber,
                    "SAVINGS",
                    new BigDecimal("1000.00"),
                    "ACTIVE"
            );

            accountId = jdbcTemplate.queryForObject(
                    "SELECT account_id FROM accounts WHERE account_number = ?",
                    Long.class,
                    accountNumber
            );

            BigDecimal originalBalance = new BigDecimal("1000.00");

            // 3. Synchronize both requests
            CountDownLatch ready = new CountDownLatch(2);
            CountDownLatch start = new CountDownLatch(1);

            final Long testAccountId = accountId;

            Callable<Transaction> depositTask = () -> {
                ready.countDown();

                if (!start.await(10, TimeUnit.SECONDS)) {
                    throw new IllegalStateException(
                            "Timed out waiting to start deposit"
                    );
                }

                return transactionService.deposit(
                        testAccountId,
                        new BigDecimal("100.00"),
                        "Concurrent idempotency test",
                        idempotencyKey
                );
            };

            // 4. Submit two identical requests
            Future<Transaction> firstFuture =
                    executor.submit(depositTask);

            Future<Transaction> secondFuture =
                    executor.submit(depositTask);

            assertTrue(
                    ready.await(10, TimeUnit.SECONDS),
                    "Both requests should be ready"
            );

            start.countDown();

            Transaction first = firstFuture.get(30, TimeUnit.SECONDS);
            Transaction second = secondFuture.get(30, TimeUnit.SECONDS);

            // 5. Check both requests return the same transaction
            assertNotNull(first);
            assertNotNull(second);

            assertEquals(
                    first.getTransactionId(),
                    second.getTransactionId(),
                    "Duplicate requests should return the same transaction"
            );

            // 6. Verify account balance changed only once
            BigDecimal finalBalance = jdbcTemplate.queryForObject(
                    "SELECT balance FROM accounts WHERE account_id = ?",
                    BigDecimal.class,
                    accountId
            );

            assertEquals(
                    0,
                    finalBalance.compareTo(
                            originalBalance.add(new BigDecimal("100.00"))
                    ),
                    "Account should receive only one ₹100 deposit"
            );

            // 7. Verify only one transaction was created
            Integer transactionCount = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM transactions " +
                            "WHERE idempotency_key = ?",
                    Integer.class,
                    idempotencyKey
            );

            assertEquals(
                    1,
                    transactionCount,
                    "Only one transaction should exist for this key"
            );

        } finally {

            executor.shutdownNow();

            // 8. Clean up temporary test data
            jdbcTemplate.update(
                    "DELETE ta FROM transaction_audit ta " +
                            "JOIN transactions t " +
                            "ON ta.transaction_id = t.transaction_id " +
                            "WHERE t.idempotency_key = ?",
                    idempotencyKey
            );

            jdbcTemplate.update(
                    "DELETE FROM transactions WHERE idempotency_key = ?",
                    idempotencyKey
            );

            jdbcTemplate.update(
                    "DELETE FROM idempotency_key_locks " +
                            "WHERE idempotency_key = ?",
                    idempotencyKey
            );

            if (accountId != null) {
                jdbcTemplate.update(
                        "DELETE FROM accounts WHERE account_id = ?",
                        accountId
                );
            }

            if (customerId != null) {
                jdbcTemplate.update(
                        "DELETE FROM customers WHERE customer_id = ?",
                        customerId
                );
            }
        }
    }
}
