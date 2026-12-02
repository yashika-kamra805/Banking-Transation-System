
package com.banking.bankingtransactionsystem.controller;

import com.banking.bankingtransactionsystem.auth.CurrentUserService;
import com.banking.bankingtransactionsystem.model.Account;
import com.banking.bankingtransactionsystem.model.Transaction;
import com.banking.bankingtransactionsystem.repository.AccountRepository;
import com.banking.bankingtransactionsystem.service.AccountService;
import com.banking.bankingtransactionsystem.service.TransactionService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/customer")
public class CustomerPortalController {

    private final CurrentUserService currentUserService;
    private final AccountService accountService;
    private final AccountRepository accountRepository;
    private final TransactionService transactionService;

    public CustomerPortalController(
            CurrentUserService currentUserService,
            AccountService accountService,
            AccountRepository accountRepository,
            TransactionService transactionService) {

        this.currentUserService = currentUserService;
        this.accountService = accountService;
        this.accountRepository = accountRepository;
        this.transactionService = transactionService;
    }

    @GetMapping("/accounts")
    public ResponseEntity<List<Account>> getMyAccounts() {

        Long customerId = currentUserService.getCurrentCustomerId();

        return ResponseEntity.ok(
                accountService.getAccountsByCustomerId(customerId)
        );
    }

    @GetMapping("/accounts/{accountId}/transactions")
    public ResponseEntity<?> getMyAccountTransactions(
            @PathVariable Long accountId) {

        Long customerId = currentUserService.getCurrentCustomerId();

        boolean accountOwned = accountRepository.belongsToCustomer(
                accountId,
                customerId
        );

        if (!accountOwned) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("message",
                            "Account not found for the logged-in customer."));
        }

        List<Transaction> transactions =
                transactionService.getTransactionsByAccountId(accountId);

        return ResponseEntity.ok(transactions);
    }
}
