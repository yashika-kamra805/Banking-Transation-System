package com.banking.bankingtransactionsystem;

import com.banking.bankingtransactionsystem.repository.FailedTransactionRepository;
import com.banking.bankingtransactionsystem.service.FailedTransactionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
class FailedTransactionServiceTest {

    @Mock
    private FailedTransactionRepository failedTransactionRepository;

    private FailedTransactionService failedTransactionService;

    @BeforeEach
    void setUp() {
        failedTransactionService =
                new FailedTransactionService(failedTransactionRepository);
    }

    @Test
    void recordFailureWithLegacyMethodShouldSaveFailedOutcome() {
        failedTransactionService.recordFailure(101L, "Insufficient balance");

        verify(failedTransactionRepository).saveFailedTransaction(
                101L,
                null,
                null,
                null,
                "Insufficient balance",
                "FAILED"
        );
    }

    @Test
    void recordFailureWithOutcomeShouldSaveNormalizedOutcome() {
        failedTransactionService.recordFailure(
                102L, "Account is blocked", " rejected "
        );

        verify(failedTransactionRepository).saveFailedTransaction(
                102L,
                null,
                null,
                null,
                "Account is blocked",
                "REJECTED"
        );
    }

    @Test
    void recordFailureShouldSaveAllProvidedDetails() {
        BigDecimal amount = new BigDecimal("1500.00");

        failedTransactionService.recordFailure(
                103L,
                5001L,
                "TRANSFER",
                amount,
                "Destination account is inactive",
                "FAILED"
        );

        verify(failedTransactionRepository).saveFailedTransaction(
                103L,
                5001L,
                "TRANSFER",
                amount,
                "Destination account is inactive",
                "FAILED"
        );
    }

    @Test
    void recordFailureShouldAcceptLowercaseOutcomeAndNormalizeIt() {
        assertDoesNotThrow(() -> failedTransactionService.recordFailure(
                104L,
                5002L,
                "WITHDRAWAL",
                new BigDecimal("200.00"),
                "Daily limit exceeded",
                "failed"
        ));

        verify(failedTransactionRepository).saveFailedTransaction(
                104L,
                5002L,
                "WITHDRAWAL",
                new BigDecimal("200.00"),
                "Daily limit exceeded",
                "FAILED"
        );
    }

    @Test
    void recordFailureShouldRejectUnsupportedOutcome() {
        assertThrows(IllegalArgumentException.class,
                () -> failedTransactionService.recordFailure(
                        105L,
                        5003L,
                        "TRANSFER",
                        new BigDecimal("300.00"),
                        "Invalid transaction state",
                        "PENDING"
                ));

        verifyNoInteractions(failedTransactionRepository);
    }

    @Test
    void recordFailureShouldRejectNullOutcome() {
        assertThrows(IllegalArgumentException.class,
                () -> failedTransactionService.recordFailure(
                        106L,
                        5004L,
                        "DEPOSIT",
                        new BigDecimal("500.00"),
                        "Validation failed",
                        null
                ));

        verifyNoInteractions(failedTransactionRepository);
    }

    @Test
    void recordFailureShouldRejectBlankOutcome() {
        assertThrows(IllegalArgumentException.class,
                () -> failedTransactionService.recordFailure(
                        107L,
                        5005L,
                        "WITHDRAWAL",
                        new BigDecimal("100.00"),
                        "Validation failed",
                        "   "
                ));

        verifyNoInteractions(failedTransactionRepository);
    }
}
