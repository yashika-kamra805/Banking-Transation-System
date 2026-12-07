
package com.banking.bankingtransactionsystem.config;

import jakarta.servlet.DispatcherType;

import com.banking.bankingtransactionsystem.auth.JwtAuthenticationFilter;

import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;

import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;

    public SecurityConfig(
            JwtAuthenticationFilter jwtAuthenticationFilter
    ) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
    }

    @Bean
    public FilterRegistrationBean<JwtAuthenticationFilter>
    jwtFilterRegistration(JwtAuthenticationFilter filter) {

        FilterRegistrationBean<JwtAuthenticationFilter> registration =
                new FilterRegistrationBean<>(filter);

        registration.setEnabled(false);

        return registration;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http)
            throws Exception {

        http
                .csrf(csrf -> csrf.disable())

                .formLogin(form -> form.disable())
                .httpBasic(basic -> basic.disable())
                .logout(logout -> logout.disable())

                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.STATELESS)
                )

                .authorizeHttpRequests(auth -> auth

                        // Public login endpoint
                        .requestMatchers(
                                HttpMethod.POST,
                                "/api/auth/login"
                        ).permitAll()

                        // Customer-only transaction PIN setup
                        .requestMatchers(
                                HttpMethod.POST,
                                "/api/auth/transaction-pin/setup"
                        ).hasRole("CUSTOMER")

                        // Public health endpoints
                        .requestMatchers(
                                "/api/health",
                                "/api/health/**"
                        ).permitAll()

                        // Admin-only endpoints
                        .requestMatchers(
                                "/api/admin",
                                "/api/admin/**"
                        ).hasRole("ADMIN")

                        // Admin performance reports
                        .requestMatchers(
                                "/api/performance",
                                "/api/performance/**"
                        ).hasRole("ADMIN")

                        // Customer-only endpoints
                        .requestMatchers(
                                "/api/customer",
                                "/api/customer/**"
                        ).hasRole("CUSTOMER")

                        // Customer transaction operations
                        .requestMatchers(
                                HttpMethod.POST,
                                "/api/transactions/deposit",
                                "/api/transactions/withdraw",
                                "/api/transactions/transfer"
                        ).hasRole("CUSTOMER")

                        // Admin transaction access
                        .requestMatchers(
                                HttpMethod.GET,
                                "/api/transactions",
                                "/api/transactions/**"
                        ).hasRole("ADMIN")

                        // Allow error dispatches
                        .dispatcherTypeMatchers(
                                DispatcherType.ERROR
                        ).permitAll()

                        // All remaining endpoints require authentication
                        .anyRequest().authenticated()
                )

                // JWT authentication filter
                .addFilterBefore(
                        jwtAuthenticationFilter,
                        UsernamePasswordAuthenticationFilter.class
                );

        return http.build();
    }
}
