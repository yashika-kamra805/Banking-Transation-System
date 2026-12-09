package com.banking.bankingtransactionsystem.auth;

import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.util.List;
import java.util.Optional;

@Repository
public class AppUserRepository {
    private final JdbcTemplate jdbcTemplate;

    public AppUserRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    private final RowMapper<AppUser> rowMapper = (rs, rowNum) -> {
        AppUser user = new AppUser();
        user.setUserId(rs.getLong("user_id"));
        user.setUsername(rs.getString("username"));
        user.setPasswordHash(rs.getString("password_hash"));
        user.setTransactionPinHash(rs.getString("transaction_pin_hash"));
        user.setRole(rs.getString("role"));
        long customerId = rs.getLong("customer_id");
        user.setCustomerId(rs.wasNull() ? null : customerId);
        user.setActive(rs.getBoolean("active"));
        user.setMustChangePassword(rs.getBoolean("must_change_password"));
        Timestamp createdAt = rs.getTimestamp("created_at");
        if (createdAt != null) user.setCreatedAt(createdAt.toLocalDateTime());
        return user;
    };

    public Optional<AppUser> findByUsername(String username) {
        String sql = "SELECT * FROM app_users WHERE username = ?";
        try {
            return Optional.ofNullable(jdbcTemplate.queryForObject(sql, rowMapper, username));
        } catch (EmptyResultDataAccessException ex) {
            return Optional.empty();
        }
    }

    public Optional<AppUser> findById(Long userId) {
        String sql = "SELECT * FROM app_users WHERE user_id = ?";
        try {
            return Optional.ofNullable(jdbcTemplate.queryForObject(sql, rowMapper, userId));
        } catch (EmptyResultDataAccessException ex) {
            return Optional.empty();
        }
    }

    public boolean existsByUsername(String username) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM app_users WHERE username = ?",
                Integer.class, username);
        return count != null && count > 0;
    }

    /** Compatibility overload for existing callers that create non-temporary users. */
    public Long createUser(String username, String passwordHash, String role, Long customerId) {
        return createUser(username, passwordHash, role, customerId, false);
    }

    public Long createUser(String username, String passwordHash, String role,
                           Long customerId, boolean mustChangePassword) {
        String sql = """
                INSERT INTO app_users
                (username, password_hash, role, customer_id, active, must_change_password)
                VALUES (?, ?, ?, ?, TRUE, ?)
                """;
        jdbcTemplate.update(sql, username, passwordHash, role, customerId, mustChangePassword);
        return jdbcTemplate.queryForObject(
                "SELECT user_id FROM app_users WHERE username = ?", Long.class, username);
    }

    public List<AppUser> findAll() {
        String sql = """
                SELECT user_id, username, password_hash, transaction_pin_hash,
                       role, customer_id, active, must_change_password, created_at
                FROM app_users
                ORDER BY user_id DESC
                """;
        return jdbcTemplate.query(sql, rowMapper);
    }

    public void updateActiveStatus(Long userId, boolean active) {
        jdbcTemplate.update("UPDATE app_users SET active = ? WHERE user_id = ?", active, userId);
    }

    public void updateTransactionPinHash(Long userId, String transactionPinHash) {
        jdbcTemplate.update(
                "UPDATE app_users SET transaction_pin_hash = ? WHERE user_id = ?",
                transactionPinHash, userId);
    }

    public void updatePasswordAndClearChangeFlag(Long userId, String passwordHash) {
        String sql = """
                UPDATE app_users
                SET password_hash = ?, must_change_password = FALSE
                WHERE user_id = ?
                """;
        jdbcTemplate.update(sql, passwordHash, userId);
    }
}
