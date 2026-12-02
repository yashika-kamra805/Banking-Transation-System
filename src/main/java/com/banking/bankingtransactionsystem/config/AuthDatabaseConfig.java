
package com.banking.bankingtransactionsystem.config;

import com.zaxxer.hikari.HikariDataSource;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;

import javax.sql.DataSource;

@Configuration
public class AuthDatabaseConfig {

    @Bean(name = "authDataSource")
    @ConfigurationProperties(prefix = "app.datasource.auth")
    public HikariDataSource authDataSource() {
        return new HikariDataSource();
    }

    @Bean(name = "authJdbcTemplate")
    public JdbcTemplate authJdbcTemplate(
            @Qualifier("authDataSource") DataSource dataSource) {

        return new JdbcTemplate(dataSource);
    }
}
