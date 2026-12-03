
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
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Date;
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

        logger.info("JWT FILTER HIT: {} {}",
                request.getMethod(),
                request.getServletPath());

        boolean bearerPresent =
                header != null && header.startsWith("Bearer ");

        logger.info("BEARER TOKEN PRESENT: {}", bearerPresent);

        if (bearerPresent) {

            String token = header.substring(7).trim();

            try {
                if (token.isEmpty()) {
                    throw new IllegalArgumentException("Empty Bearer token");
                }

                // Parse JWT and verify its signature
                Claims claims = jwtService.extractClaims(token);

                // Validate expiration explicitly
                Date expiration = claims.getExpiration();

                if (expiration == null || !expiration.after(new Date())) {
                    throw new IllegalArgumentException(
                            "JWT is expired or has no expiration claim");
                }

                String username = claims.getSubject();
                String role = claims.get("role", String.class);

                logger.info("JWT VALID: username={}, role={}",
                        username, role);

                if (username == null || username.isBlank()
                        || role == null || role.isBlank()) {

                    throw new IllegalArgumentException(
                            "JWT username or role claim is missing");
                }

                // Normalize role
                role = role.trim().toUpperCase(Locale.ROOT);

                if (role.startsWith("ROLE_")) {
                    role = role.substring(5);
                }

                String authority = "ROLE_" + role;

                // Set authentication only if not already authenticated
                if (SecurityContextHolder.getContext()
                        .getAuthentication() == null) {

                    UsernamePasswordAuthenticationToken authentication =
                            new UsernamePasswordAuthenticationToken(
                                    username,
                                    null,
                                    List.of(
                                            new SimpleGrantedAuthority(authority)
                                    )
                            );

                    authentication.setDetails(
                            new WebAuthenticationDetailsSource()
                                    .buildDetails(request)
                    );

                    SecurityContextHolder.getContext()
                            .setAuthentication(authentication);

                    logger.info(
                            "JWT AUTHENTICATED: username={}, authority={}",
                            username,
                            authority
                    );
                }

            } catch (Exception exception) {

                logger.warn(
                        "JWT AUTHENTICATION FAILED: {} - {}",
                        exception.getClass().getSimpleName(),
                        exception.getMessage()
                );

                SecurityContextHolder.clearContext();
            }

        } else {
            logger.warn(
                    "NO BEARER TOKEN: {} {}",
                    request.getMethod(),
                    request.getServletPath()
            );
        }

        filterChain.doFilter(request, response);
    }
}
