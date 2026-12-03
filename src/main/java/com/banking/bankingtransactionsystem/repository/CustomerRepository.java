package com.banking.bankingtransactionsystem.repository;

import com.banking.bankingtransactionsystem.model.Customer;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;

import java.sql.PreparedStatement;
import java.sql.Statement;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.util.List;
import java.util.Optional;

@Repository
public class CustomerRepository {

    private final JdbcTemplate jdbcTemplate;

    public CustomerRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    private final RowMapper<Customer> customerRowMapper = (rs, rowNum) -> {
        Customer customer = new Customer();

        customer.setCustomerId(rs.getLong("customer_id"));
        customer.setFullName(rs.getString("full_name"));
        customer.setEmail(rs.getString("email"));
        customer.setPhone(rs.getString("phone"));
        customer.setAddress(rs.getString("address"));

        Timestamp timestamp = rs.getTimestamp("created_at");
        if (timestamp != null) {
            customer.setCreatedAt(timestamp.toLocalDateTime());
        }

        return customer;
    };

    public Long save(Customer customer) {
        String sql = """
                INSERT INTO customers
                (full_name, email, phone, address)
                VALUES (?, ?, ?, ?)
                """;

        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(connection -> {
            PreparedStatement statement = connection.prepareStatement(
                    sql, Statement.RETURN_GENERATED_KEYS);
            statement.setString(1, customer.getFullName());
            statement.setString(2, customer.getEmail());
            statement.setString(3, customer.getPhone());
            statement.setString(4, customer.getAddress());
            return statement;
        }, keyHolder);

        Number generatedKey = keyHolder.getKey();
        if (generatedKey == null) {
            throw new IllegalStateException("Could not retrieve the new customer ID");
        }

        Long customerId = generatedKey.longValue();
        customer.setCustomerId(customerId);
        return customerId;
    }

    public Optional<Customer> findById(Long customerId) {
        String sql = """
                SELECT * FROM customers
                WHERE customer_id = ?
                """;

        List<Customer> customers = jdbcTemplate.query(
                sql, customerRowMapper, customerId
        );

        return customers.stream().findFirst();
    }

    public List<Customer> findAll() {
        String sql = "SELECT * FROM customers ORDER BY customer_id";

        return jdbcTemplate.query(sql, customerRowMapper);
    }

    public boolean existsByEmail(String email) {
        String sql = """
                SELECT COUNT(*) FROM customers
                WHERE email = ?
                """;

        Integer count = jdbcTemplate.queryForObject(
                sql, Integer.class, email
        );

        return count != null && count > 0;
    }
}

