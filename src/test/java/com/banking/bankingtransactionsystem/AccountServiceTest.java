package com.banking.bankingtransactionsystem.service;

import com.banking.bankingtransactionsystem.model.Account;
import com.banking.bankingtransactionsystem.repository.AccountRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Unit tests for account creation rules; no live database is required. */
@ExtendWith(MockitoExtension.class)
class AccountServiceTest {

    @Mock private AccountRepository accountRepository;
    @Mock private JdbcTemplate jdbcTemplate;
    @InjectMocks private AccountService accountService;

    @Test
    void createAccountShouldSaveValidSavingsAccount() {
        when(jdbcTemplate.queryForObject(anyString(), eq(Integer.class), eq(7L)))
                .thenReturn(1);
        when(accountRepository.findByAccountNumber(anyString())).thenReturn(List.of());
        when(accountRepository.save(any(Account.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Account saved = accountService.createAccount(7L, "savings", new BigDecimal("500.00"));

        assertEquals(7L, saved.getCustomerId());
        assertEquals("SAVINGS", saved.getAccountType());
        assertEquals(new BigDecimal("500.00"), saved.getBalance());
        assertEquals("ACTIVE", saved.getStatus());
        assertNotNull(saved.getAccountNumber());
        assertEquals(16, saved.getAccountNumber().length());
        verify(accountRepository).save(any(Account.class));
    }

    @Test
    void createAccountShouldRejectInvalidCustomerId() {
        assertThrows(IllegalArgumentException.class,
                () -> accountService.createAccount(0L, "SAVINGS", BigDecimal.ZERO));
        verifyNoInteractions(jdbcTemplate, accountRepository);
    }

    @Test
    void createAccountShouldRejectUnknownCustomer() {
        when(jdbcTemplate.queryForObject(anyString(), eq(Integer.class), eq(99L)))
                .thenReturn(0);

        assertThrows(IllegalArgumentException.class,
                () -> accountService.createAccount(99L, "SAVINGS", BigDecimal.ZERO));
        verify(accountRepository, never()).save(any());
    }

    @Test
    void createAccountShouldRejectUnsupportedAccountType() {
        when(jdbcTemplate.queryForObject(anyString(), eq(Integer.class), eq(7L)))
                .thenReturn(1);

        assertThrows(IllegalArgumentException.class,
                () -> accountService.createAccount(7L, "FIXED_DEPOSIT", BigDecimal.ZERO));
        verify(accountRepository, never()).save(any());
    }

    @Test
    void createAccountShouldRejectNegativeOpeningBalance() {
        when(jdbcTemplate.queryForObject(anyString(), eq(Integer.class), eq(7L)))
                .thenReturn(1);

        assertThrows(IllegalArgumentException.class,
                () -> accountService.createAccount(7L, "CURRENT", new BigDecimal("-1.00")));
        verify(accountRepository, never()).save(any());
    }
}
