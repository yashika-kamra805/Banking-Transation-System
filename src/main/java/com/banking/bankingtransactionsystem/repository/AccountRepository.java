package com.banking.bankingtransactionsystem.repository;

import com.banking.bankingtransactionsystem.model.Account;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Repository
public class AccountRepository {

    private final JdbcTemplate jdbcTemplate;

    public AccountRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    private final RowMapper<Account> accountRowMapper = (rs, rowNum) -> {
        Account account = new Account();
        account.setAccountId(rs.getLong("account_id"));
        account.setCustomerId(rs.getLong("customer_id"));
        account.setAccountNumber(rs.getString("account_number"));
        account.setAccountType(rs.getString("account_type"));
        account.setBalance(rs.getBigDecimal("balance"));
        account.setStatus(rs.getString("status"));

        Timestamp timestamp = rs.getTimestamp("created_at");
        if (timestamp != null) {
            account.setCreatedAt(timestamp.toLocalDateTime());
        }
        return account;
    };

    public Account save(Account account) {
        String sql = """
                INSERT INTO accounts
                (customer_id, account_number, account_type, balance, status)
                VALUES (?, ?, ?, ?, ?)
                """;

        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(connection -> {
            PreparedStatement ps = connection.prepareStatement(
                    sql, Statement.RETURN_GENERATED_KEYS);
            ps.setLong(1, account.getCustomerId());
            ps.setString(2, account.getAccountNumber());
            ps.setString(3, account.getAccountType());
            ps.setBigDecimal(4, account.getBalance());
            ps.setString(5, account.getStatus());
            return ps;
        }, keyHolder);

        Number generatedId = keyHolder.getKey();
        if (generatedId != null) {
            account.setAccountId(generatedId.longValue());
        }

        return jdbcTemplate.queryForObject(
                "SELECT * FROM accounts WHERE account_id = ?",
                accountRowMapper,
                account.getAccountId());
    }

    public List<Account> findByCustomerId(Long customerId) {
        String sql = """
                SELECT * FROM accounts
                WHERE customer_id = ?
                ORDER BY account_id
                """;
        return jdbcTemplate.query(sql, accountRowMapper, customerId);
    }

    public List<Account> findByAccountNumber(String accountNumber) {
        String sql = """
                SELECT * FROM accounts
                WHERE account_number = ?
                """;
        return jdbcTemplate.query(sql, accountRowMapper, accountNumber);
    }

    /**
     * Finds a recipient account by its public account number and returns only
     * the details needed by the recipient-verification screen.
     */
    public Optional<Map<String, Object>> findRecipientByAccountNumber(
            String accountNumber) {

        String sql = """
                SELECT
                    a.account_id,
                    a.account_number,
                    a.account_type,
                    a.status,
                    c.full_name AS recipient_name
                FROM accounts a
                JOIN customers c ON c.customer_id = a.customer_id
                WHERE a.account_number = ?
                """;

        List<Map<String, Object>> rows =
                jdbcTemplate.queryForList(sql, accountNumber);
        return rows.stream().findFirst();
    }

    public List<Account> findAll() {
        String sql = "SELECT * FROM accounts ORDER BY account_id";
        return jdbcTemplate.query(sql, accountRowMapper);
    }

    /**
     * Locks one account row until the surrounding transaction commits or rolls back.
     * Call only from a method running inside a Spring-managed transaction.
     */
    public Optional<Map<String, Object>> findByIdForUpdate(Long accountId) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT account_id, balance, status FROM accounts WHERE account_id = ? FOR UPDATE",
                accountId);
        return rows.stream().findFirst();
    }

    public boolean belongsToCustomer(Long accountId, Long customerId) {
        String sql = """
                SELECT COUNT(*)
                FROM accounts
                WHERE account_id = ?
                  AND customer_id = ?
                """;

        Integer count = jdbcTemplate.queryForObject(
                sql, Integer.class, accountId, customerId);
        return count != null && count > 0;
    }
}
