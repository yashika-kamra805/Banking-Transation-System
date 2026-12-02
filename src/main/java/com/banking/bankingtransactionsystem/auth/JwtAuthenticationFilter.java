package com.banking.bankingtransactionsystem.auth;

import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.Locale;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final Logger logger =
            LoggerFactory.getLogger(JwtAuthenticationFilter.class);

    private final JwtService jwtService;

    public JwtAuthenticationFilter(JwtService jwtService) {
        this.jwtService = jwtService;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {

        String path = request.getServletPath();

        return ("/api/auth/login".equals(path)
                && "POST".equalsIgnoreCase(request.getMethod()))
                || path.equals("/api/health")
                || path.startsWith("/api/health/");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        String header = request.getHeader("Authorization");

        if (header != null && header.startsWith("Bearer ")) {

            String token = header.substring(7);

            try {
                // Parse and validate JWT
                // JJWT verifies the signature and expiration here.
                Claims claims = jwtService.extractClaims(token);

                String username = claims.getSubject();
                String role = claims.get("role", String.class);

                if (username == null || username.isBlank()
                        || role == null || role.isBlank()) {

                    logger.warn("JWT rejected: username or role claim is missing.");
                    SecurityContextHolder.clearContext();

                } else if (SecurityContextHolder.getContext()
                        .getAuthentication() == null) {

                    // Normalize role
                    role = role.trim().toUpperCase(Locale.ROOT);

                    if (role.startsWith("ROLE_")) {
                        role = role.substring(5);
                    }

                    // Create Spring Security authority
                    String authority = "ROLE_" + role;

                    UsernamePasswordAuthenticationToken authentication =
                            new UsernamePasswordAuthenticationToken(
                                    username,
                                    null,
                                    List.of(
                                            new SimpleGrantedAuthority(authority)
                                    )
                            );

                    SecurityContextHolder.getContext()
                            .setAuthentication(authentication);

                    logger.debug(
                            "JWT authenticated. Username: {}, Authority: {}",
                            username,
                            authority
                    );
                }

            } catch (Exception exception) {

                logger.warn(
                        "JWT authentication failed: {} - {}",
                        exception.getClass().getSimpleName(),
                        exception.getMessage()
                );

                SecurityContextHolder.clearContext();
            }
        }

        filterChain.doFilter(request, response);
    }
}
