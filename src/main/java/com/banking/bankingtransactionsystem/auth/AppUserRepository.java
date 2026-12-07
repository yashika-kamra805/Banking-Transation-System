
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
        user.setTransactionPinHash(
                rs.getString("transaction_pin_hash")
        );
        user.setRole(rs.getString("role"));

        long customerId = rs.getLong("customer_id");
        user.setCustomerId(rs.wasNull() ? null : customerId);

        user.setActive(rs.getBoolean("active"));

        Timestamp createdAt = rs.getTimestamp("created_at");
        if (createdAt != null) {
            user.setCreatedAt(createdAt.toLocalDateTime());
        }

        return user;
    };

    public Optional<AppUser> findByUsername(String username) {
        String sql = """
                SELECT *
                FROM app_users
                WHERE username = ?
                """;

        try {
            AppUser user = jdbcTemplate.queryForObject(
                    sql, rowMapper, username
            );
            return Optional.ofNullable(user);

        } catch (EmptyResultDataAccessException ex) {
            return Optional.empty();
        }
    }

    public Optional<AppUser> findById(Long userId) {
        String sql = """
                SELECT *
                FROM app_users
                WHERE user_id = ?
                """;

        try {
            AppUser user = jdbcTemplate.queryForObject(
                    sql, rowMapper, userId
            );
            return Optional.ofNullable(user);

        } catch (EmptyResultDataAccessException ex) {
            return Optional.empty();
        }
    }

    public boolean existsByUsername(String username) {
        String sql = "SELECT COUNT(*) FROM app_users WHERE username = ?";
        Integer count = jdbcTemplate.queryForObject(
                sql, Integer.class, username
        );
        return count != null && count > 0;
    }

    public Long createUser(
            String username,
            String passwordHash,
            String role,
            Long customerId
    ) {
        String sql = """
                INSERT INTO app_users
                (username, password_hash, role, customer_id, active)
                VALUES (?, ?, ?, ?, TRUE)
                """;

        jdbcTemplate.update(
                sql,
                username,
                passwordHash,
                role,
                customerId
        );

        return jdbcTemplate.queryForObject(
                "SELECT user_id FROM app_users WHERE username = ?",
                Long.class,
                username
        );
    }

    public List<AppUser> findAll() {
        String sql = """
                SELECT user_id, username, password_hash, role,
                       customer_id, active, created_at,
                       NULL AS transaction_pin_hash
                FROM app_users
                ORDER BY user_id DESC
                """;

        return jdbcTemplate.query(sql, rowMapper);
    }

    public void updateActiveStatus(Long userId, boolean active) {
        String sql = """
                UPDATE app_users
                SET active = ?
                WHERE user_id = ?
                """;

        jdbcTemplate.update(sql, active, userId);
    }

    // Save the securely hashed transaction PIN
    public void updateTransactionPinHash(
            Long userId,
            String transactionPinHash
    ) {
        String sql = """
                UPDATE app_users
                SET transaction_pin_hash = ?
                WHERE user_id = ?
                """;

        jdbcTemplate.update(sql, transactionPinHash, userId);
    }
}
