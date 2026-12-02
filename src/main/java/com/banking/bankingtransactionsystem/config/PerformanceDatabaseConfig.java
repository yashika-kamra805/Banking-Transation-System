
package com.banking.bankingtransactionsystem.config;

import com.zaxxer.hikari.HikariDataSource;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.jdbc.DataSourceProperties;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;

import javax.sql.DataSource;

@Configuration
@Profile("performance")
public class PerformanceDatabaseConfig {

    // Main banking database
    @Bean
    @Primary
    @ConfigurationProperties("spring.datasource")
    public DataSourceProperties mainDataSourceProperties() {
        return new DataSourceProperties();
    }

    @Bean(name = "dataSource")
    @Primary
    @ConfigurationProperties("spring.datasource.hikari")
    public HikariDataSource dataSource(
            @Qualifier("mainDataSourceProperties")
            DataSourceProperties properties) {

        return properties.initializeDataSourceBuilder()
                .type(HikariDataSource.class)
                .build();
    }

    // Performance database
    @Bean(name = "performanceDataSource")
    @ConfigurationProperties("app.datasource.performance")
    public HikariDataSource performanceDataSource() {
        return new HikariDataSource();
    }

    // Main banking JdbcTemplate
    @Bean(name = "jdbcTemplate")
    @Primary
    public JdbcTemplate jdbcTemplate(
            @Qualifier("dataSource") DataSource dataSource) {
        return new JdbcTemplate(dataSource);
    }

    // Performance JdbcTemplate
    @Bean(name = "performanceJdbcTemplate")
    public JdbcTemplate performanceJdbcTemplate(
            @Qualifier("performanceDataSource") DataSource dataSource) {
        return new JdbcTemplate(dataSource);
    }
}
