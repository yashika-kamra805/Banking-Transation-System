
package com.banking.bankingtransactionsystem.auth;

import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.sql.Types;
import java.util.List;
import java.util.Optional;

@Repository
public class AppUserRepository {

    private final JdbcTemplate jdbcTemplate;

    public AppUserRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    // Maps database records to AppUser objects
    private final RowMapper<AppUser> rowMapper = (rs, rowNum) -> {

        AppUser user = new AppUser();

        user.setUserId(rs.getLong("user_id"));
        user.setUsername(rs.getString("username"));
        user.setPasswordHash(rs.getString("password_hash"));
        user.setTransactionPinHash(
                rs.getString("transaction_pin_hash"));

        user.setRole(rs.getString("role"));

        long customerId = rs.getLong("customer_id");
        user.setCustomerId(rs.wasNull() ? null : customerId);

        user.setActive(rs.getBoolean("active"));

        user.setMustChangePassword(
                rs.getBoolean("must_change_password"));

        Timestamp createdAt = rs.getTimestamp("created_at");

        if (createdAt != null) {
            user.setCreatedAt(createdAt.toLocalDateTime());
        }

        return user;
    };

    // Find user by username
    public Optional<AppUser> findByUsername(String username) {

        String sql = """
                SELECT *
                FROM app_users
                WHERE username = ?
                """;

        try {
            return Optional.ofNullable(
                    jdbcTemplate.queryForObject(
                            sql, rowMapper, username));

        } catch (EmptyResultDataAccessException ex) {
            return Optional.empty();
        }
    }

    // Find user by ID
    public Optional<AppUser> findById(Long userId) {

        String sql = """
                SELECT *
                FROM app_users
                WHERE user_id = ?
                """;

        try {
            return Optional.ofNullable(
                    jdbcTemplate.queryForObject(
                            sql, rowMapper, userId));

        } catch (EmptyResultDataAccessException ex) {
            return Optional.empty();
        }
    }

    // Check whether username already exists
    public boolean existsByUsername(String username) {

        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM app_users WHERE username = ?",
                Integer.class,
                username
        );

        return count != null && count > 0;
    }

    // Compatibility method for existing callers
    public Long createUser(
            String username,
            String passwordHash,
            String role,
            Long customerId) {

        return createUser(
                username,
                passwordHash,
                role,
                customerId,
                false
        );
    }

    // Create user with temporary password flag
    public Long createUser(
            String username,
            String passwordHash,
            String role,
            Long customerId,
            boolean mustChangePassword) {

        String sql = """
                INSERT INTO app_users
                (
                    username,
                    password_hash,
                    role,
                    customer_id,
                    active,
                    must_change_password
                )
                VALUES (?, ?, ?, ?, TRUE, ?)
                """;

        KeyHolder keyHolder = new GeneratedKeyHolder();

        jdbcTemplate.update(connection -> {

            PreparedStatement ps = connection.prepareStatement(
                    sql,
                    Statement.RETURN_GENERATED_KEYS
            );

            ps.setString(1, username);
            ps.setString(2, passwordHash);
            ps.setString(3, role);

            if (customerId == null) {
                ps.setNull(4, Types.BIGINT);
            } else {
                ps.setLong(4, customerId);
            }

            ps.setBoolean(5, mustChangePassword);

            return ps;

        }, keyHolder);

        Number generatedId = keyHolder.getKey();

        if (generatedId == null) {
            throw new IllegalStateException(
                    "Failed to retrieve generated user ID");
        }

        return generatedId.longValue();
    }

    // Retrieve all users
    public List<AppUser> findAll() {

        String sql = """
                SELECT user_id,
                       username,
                       password_hash,
                       transaction_pin_hash,
                       role,
                       customer_id,
                       active,
                       must_change_password,
                       created_at
                FROM app_users
                ORDER BY user_id DESC
                """;

        return jdbcTemplate.query(sql, rowMapper);
    }

    // Update account active status
    public void updateActiveStatus(Long userId, boolean active) {

        jdbcTemplate.update(
                """
                UPDATE app_users
                SET active = ?
                WHERE user_id = ?
                """,
                active,
                userId
        );
    }

    // Update transaction PIN hash
    public void updateTransactionPinHash(
            Long userId,
            String transactionPinHash) {

        jdbcTemplate.update(
                """
                UPDATE app_users
                SET transaction_pin_hash = ?
                WHERE user_id = ?
                """,
                transactionPinHash,
                userId
        );
    }

    // Update password and clear first-login flag
    public void updatePasswordAndClearChangeFlag(
            Long userId,
            String passwordHash) {

        String sql = """
                UPDATE app_users
                SET password_hash = ?,
                    must_change_password = FALSE
                WHERE user_id = ?
                """;

        int updatedRows = jdbcTemplate.update(
                sql,
                passwordHash,
                userId
        );

        if (updatedRows == 0) {
            throw new IllegalArgumentException(
                    "User not found with ID: " + userId);
        }
    }
}
