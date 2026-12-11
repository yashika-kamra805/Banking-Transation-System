package com.banking.bankingtransactionsystem;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.mail.javamail.JavaMailSender;
import com.banking.bankingtransactionsystem.repository.AccountRepository;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class AccountRepositoryLockingTest {
    @MockitoBean
    private JavaMailSender javaMailSender;

    @Test
    void findByIdForUpdateUsesRowLockAndReturnsAccountRow() {
        JdbcTemplate jdbcTemplate = mock(JdbcTemplate.class);
        AccountRepository repository = new AccountRepository(jdbcTemplate);
        Map<String, Object> row = Map.of(
                "account_id", 71L,
                "balance", new java.math.BigDecimal("1000.00"),
                "status", "ACTIVE"
        );
        when(jdbcTemplate.queryForList(anyString(), eq(71L)))
                .thenReturn(List.of(row));

        var result = repository.findByIdForUpdate(71L);

        assertTrue(result.isPresent());
        assertEquals(71L, ((Number) result.get().get("account_id")).longValue());
        verify(jdbcTemplate).queryForList(
                argThat(sql -> sql.toUpperCase().contains("FOR UPDATE")), eq(71L));
    }

    @Test
    void findByIdForUpdateReturnsEmptyWhenAccountDoesNotExist() {
        JdbcTemplate jdbcTemplate = mock(JdbcTemplate.class);
        AccountRepository repository = new AccountRepository(jdbcTemplate);
        when(jdbcTemplate.queryForList(anyString(), eq(999L)))
                .thenReturn(List.of());

        assertTrue(repository.findByIdForUpdate(999L).isEmpty());
    }
}
