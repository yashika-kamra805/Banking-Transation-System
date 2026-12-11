package com.banking.bankingtransactionsystem.controller;

import com.banking.bankingtransactionsystem.auth.CurrentUserService;
import com.banking.bankingtransactionsystem.model.Account;
import com.banking.bankingtransactionsystem.model.Transaction;
import com.banking.bankingtransactionsystem.model.FailedTransaction;
import com.banking.bankingtransactionsystem.repository.AccountRepository;
import com.banking.bankingtransactionsystem.repository.CustomerAnalyticsRepository;
import com.banking.bankingtransactionsystem.repository.FailedTransactionRepository;
import com.banking.bankingtransactionsystem.service.AccountService;
import com.banking.bankingtransactionsystem.service.TransactionService;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/customer")
public class CustomerPortalController {

    private final CurrentUserService currentUserService;
    private final AccountService accountService;
    private final AccountRepository accountRepository;
    private final TransactionService transactionService;
    private final FailedTransactionRepository failedTransactionRepository;
    private final CustomerAnalyticsRepository customerAnalyticsRepository;
    private final JdbcTemplate jdbcTemplate;

    public CustomerPortalController(
            CurrentUserService currentUserService,
            AccountService accountService,
            AccountRepository accountRepository,
            TransactionService transactionService,
            FailedTransactionRepository failedTransactionRepository,
            CustomerAnalyticsRepository customerAnalyticsRepository,
            JdbcTemplate jdbcTemplate) {

        this.currentUserService = currentUserService;
        this.accountService = accountService;
        this.accountRepository = accountRepository;
        this.transactionService = transactionService;
        this.failedTransactionRepository = failedTransactionRepository;
        this.customerAnalyticsRepository = customerAnalyticsRepository;
        this.jdbcTemplate = jdbcTemplate;
    }

    // Get logged-in customer's accounts
    @GetMapping("/accounts")
    public ResponseEntity<List<Account>> getMyAccounts() {
        Long customerId = currentUserService.getCurrentCustomerId();
        return ResponseEntity.ok(accountService.getAccountsByCustomerId(customerId));
    }

    /*
     * Verify a recipient using the account number.
     * Only minimal recipient information is returned for transfer confirmation.
     */
    @GetMapping("/recipient")
    public ResponseEntity<?> getRecipientByAccountNumber(
            @RequestParam String accountNumber) {

        if (accountNumber == null || accountNumber.isBlank()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Destination account number is required."));
        }

        List<Map<String, Object>> matches = jdbcTemplate.queryForList(
                "SELECT a.account_id, a.account_number, a.account_type, a.status, " +
                        "c.full_name AS account_holder_name " +
                        "FROM accounts a " +
                        "JOIN customers c ON c.customer_id = a.customer_id " +
                        "WHERE a.account_number = ?",
                accountNumber.trim()
        );

        if (matches.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("message", "No account was found with this account number."));
        }

        Map<String, Object> account = matches.get(0);
        String status = String.valueOf(account.get("status"));

        if (!"ACTIVE".equalsIgnoreCase(status)) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "The destination account is not active."));
        }

        Map<String, Object> recipient = new LinkedHashMap<>();
        recipient.put("accountId", account.get("account_id"));
        recipient.put("accountNumber", account.get("account_number"));
        recipient.put("accountType", account.get("account_type"));
        recipient.put("accountHolderName", account.get("account_holder_name"));

        return ResponseEntity.ok(recipient);
    }

    // Get successful and failed transaction history
    @GetMapping("/accounts/{accountId}/transactions")
    public ResponseEntity<?> getMyAccountTransactions(@PathVariable Long accountId) {
        Long customerId = currentUserService.getCurrentCustomerId();

        boolean accountOwned = accountRepository.belongsToCustomer(accountId, customerId);

        if (!accountOwned) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("message", "Account not found for the logged-in customer."));
        }

        List<Map<String, Object>> history = new ArrayList<>();

        // Successful transactions
        List<Transaction> transactions =
                transactionService.getTransactionsByAccountId(accountId);

        for (Transaction transaction : transactions) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("transactionId", transaction.getTransactionId());
            item.put("failedId", null);
            item.put("accountId", accountId);
            item.put("transactionType", transaction.getTransactionType());
            item.put("amount", transaction.getAmount());
            item.put("status", transaction.getStatus());
            item.put("description", transaction.getDescription());
            item.put("failureReason", null);
            item.put("createdAt", transaction.getCreatedAt());
            history.add(item);
        }

        // Failed and rejected attempts
        List<FailedTransaction> failedTransactions =
                failedTransactionRepository.findByAccountId(accountId);

        for (FailedTransaction failed : failedTransactions) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("transactionId", failed.getTransactionId());
            item.put("failedId", failed.getFailedId());
            item.put("accountId", failed.getAccountId());
            item.put("transactionType", failed.getTransactionType());
            item.put("amount", failed.getAmount());
            item.put("status", failed.getOutcome());
            item.put("description", failed.getErrorMessage());
            item.put("failureReason", failed.getErrorMessage());
            item.put("createdAt", failed.getAttemptedAt());
            history.add(item);
        }

        // Newest attempts first
        history.sort(Comparator.comparing(
                (Map<String, Object> item) -> (LocalDateTime) item.get("createdAt"),
                Comparator.nullsLast(Comparator.reverseOrder())
        ));

        return ResponseEntity.ok(history);
    }

    // Get spending analytics for logged-in customer
    @GetMapping("/analytics")
    public ResponseEntity<?> getCustomerAnalytics(
            @RequestParam(defaultValue = "2026") int year) {

        Long customerId = currentUserService.getCurrentCustomerId();

        if (year < 2000 || year > 2100) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Invalid year"));
        }

        List<Map<String, Object>> monthlyData =
                customerAnalyticsRepository.getMonthlyAnalytics(customerId, year);

        BigDecimal totalDeposits = BigDecimal.ZERO;
        BigDecimal totalWithdrawals = BigDecimal.ZERO;
        BigDecimal totalTransfers = BigDecimal.ZERO;

        for (Map<String, Object> month : monthlyData) {
            totalDeposits = totalDeposits.add(
                    new BigDecimal(month.get("deposits").toString()));
            totalWithdrawals = totalWithdrawals.add(
                    new BigDecimal(month.get("withdrawals").toString()));
            totalTransfers = totalTransfers.add(
                    new BigDecimal(month.get("transfers").toString()));
        }

        BigDecimal netCashFlow = totalDeposits.subtract(totalWithdrawals);

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("year", year);
        response.put("totalDeposits", totalDeposits);
        response.put("totalWithdrawals", totalWithdrawals);
        response.put("totalTransfers", totalTransfers);
        response.put("netCashFlow", netCashFlow);
        response.put("monthlySummary", monthlyData);

        return ResponseEntity.ok(response);
    }
}
