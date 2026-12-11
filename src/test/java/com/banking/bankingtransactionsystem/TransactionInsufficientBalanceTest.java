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
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class TransactionInsufficientBalanceTest {
    @MockitoBean
    private JavaMailSender javaMailSender;

    @Autowired
    private TransactionService transactionService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void withdrawalWithInsufficientBalanceShouldNotChangeBalance() {

        String uniqueId = UUID.randomUUID().toString();

        Long customerId = null;
        Long accountId = null;
        Long previousMaxFailedId = null;

        BigDecimal initialBalance = new BigDecimal("100.00");

        try {
            // Create temporary customer
            KeyHolder customerKeyHolder = new GeneratedKeyHolder();

            jdbcTemplate.update(connection -> {
                PreparedStatement ps = connection.prepareStatement(
                        """
                        INSERT INTO customers
                        (full_name, email, phone, address)
                        VALUES (?, ?, ?, ?)
                        """,
                        Statement.RETURN_GENERATED_KEYS
                );

                ps.setString(1, "Insufficient Balance Test");
                ps.setString(2, "test-" + uniqueId + "@example.com");
                ps.setString(3, "9999999999");
                ps.setString(4, "Test Address");

                return ps;
            }, customerKeyHolder);

            customerId = customerKeyHolder.getKey().longValue();

            // Final copy for the account creation lambda
            final Long testCustomerId = customerId;

            // Create temporary account
            KeyHolder accountKeyHolder = new GeneratedKeyHolder();

            jdbcTemplate.update(connection -> {
                PreparedStatement ps = connection.prepareStatement(
                        """
                        INSERT INTO accounts
                        (customer_id, account_number, account_type, balance, status)
                        VALUES (?, ?, ?, ?, ?)
                        """,
                        Statement.RETURN_GENERATED_KEYS
                );

                ps.setLong(1, testCustomerId);
                ps.setString(2, "9" + uniqueId.replace("-", "").substring(0, 11));
                ps.setString(3, "SAVINGS");
                ps.setBigDecimal(4, initialBalance);
                ps.setString(5, "ACTIVE");

                return ps;
            }, accountKeyHolder);

            accountId = accountKeyHolder.getKey().longValue();

            // Final copy for withdrawal and balance-check operations
            final Long testAccountId = accountId;

            // Remember existing failure records
            previousMaxFailedId = jdbcTemplate.queryForObject(
                    "SELECT COALESCE(MAX(failed_id), 0) FROM failed_transactions",
                    Long.class
            );

            // Attempt withdrawal greater than account balance
            assertThrows(
                    InsufficientBalanceException.class,
                    () -> transactionService.withdraw(
                            testAccountId,
                            new BigDecimal("150.00"),
                            "Insufficient balance test",
                            "INSUFFICIENT-TEST-" + uniqueId
                    )
            );

            // Verify failure record was created
            Long newFailedId = jdbcTemplate.queryForObject(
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

            assertNotNull(
                    newFailedId,
                    "A failed transaction record should be created"
            );

            // Verify account balance remains unchanged
            BigDecimal finalBalance = jdbcTemplate.queryForObject(
                    "SELECT balance FROM accounts WHERE account_id = ?",
                    BigDecimal.class,
                    testAccountId
            );

            assertEquals(
                    0,
                    finalBalance.compareTo(initialBalance),
                    "Balance should remain unchanged after rejected withdrawal"
            );

            assertTrue(
                    finalBalance.compareTo(BigDecimal.ZERO) >= 0,
                    "Account balance should never become negative"
            );

        } finally {

            // Clean up failure records created after the test started
            if (previousMaxFailedId != null) {
                jdbcTemplate.update(
                        """
                        DELETE FROM failed_transactions
                        WHERE failed_id > ?
                        AND error_message = ?
                        """,
                        previousMaxFailedId,
                        "Insufficient account balance"
                );
            }

            // Delete temporary account
            if (accountId != null) {
                jdbcTemplate.update(
                        "DELETE FROM accounts WHERE account_id = ?",
                        accountId
                );
            }

            // Delete temporary customer
            if (customerId != null) {
                jdbcTemplate.update(
                        "DELETE FROM customers WHERE customer_id = ?",
                        customerId
                );
            }
        }
    }
}
