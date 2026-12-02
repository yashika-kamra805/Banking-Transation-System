
package com.banking.bankingtransactionsystem.service;

import com.banking.bankingtransactionsystem.repository.FailedTransactionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;

@Service
public class FailedTransactionService {

    private final FailedTransactionRepository failedTransactionRepository;

    private static final Set<String> VALID_OUTCOMES =
            Set.of("FAILED", "REJECTED");

    public FailedTransactionService(
            FailedTransactionRepository failedTransactionRepository) {

        this.failedTransactionRepository = failedTransactionRepository;
    }

    // Keeps compatibility with existing calls.
    // Existing failures are recorded as FAILED.
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordFailure(Long transactionId, String errorMessage) {
        recordFailure(transactionId, errorMessage, "FAILED");
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordFailure(
            Long transactionId,
            String errorMessage,
            String outcome) {

        String normalizedOutcome =
                outcome == null ? "" : outcome.trim().toUpperCase();

        if (!VALID_OUTCOMES.contains(normalizedOutcome)) {
            throw new IllegalArgumentException(
                    "Outcome must be FAILED or REJECTED"
            );
        }

        failedTransactionRepository.saveFailedTransaction(
                transactionId,
                errorMessage,
                normalizedOutcome
        );
    }
}
