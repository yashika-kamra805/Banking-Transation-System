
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
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final Logger logger =
            LoggerFactory.getLogger(JwtAuthenticationFilter.class);

    private static final String CHANGE_PASSWORD_PATH =
            "/api/auth/change-password";

    private final JwtService jwtService;
    private final AppUserRepository appUserRepository;

    public JwtAuthenticationFilter(
            JwtService jwtService,
            AppUserRepository appUserRepository) {

        this.jwtService = jwtService;
        this.appUserRepository = appUserRepository;
    }

    // Skip JWT validation for public endpoints
    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {

        String path = request.getServletPath();

        return ("POST".equalsIgnoreCase(request.getMethod())
                && "/api/auth/login".equals(path))

                || "/api/health".equals(path)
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

        if (!bearerPresent) {
            filterChain.doFilter(request, response);
            return;
        }

        String token = header.substring(7).trim();

        try {

            if (token.isEmpty()) {
                throw new IllegalArgumentException(
                        "Empty Bearer token");
            }

            // Verify JWT signature and expiration
            Claims claims = jwtService.extractClaims(token);

            String username = claims.getSubject();

            if (username == null || username.isBlank()) {
                throw new IllegalArgumentException(
                        "JWT username is missing");
            }

            // Load latest account information from database
            AppUser user = appUserRepository
                    .findByUsername(username)
                    .orElseThrow(() ->
                            new IllegalArgumentException(
                                    "User account not found"));

            // Check whether account is active
            if (!user.isActive()) {

                logger.warn("Inactive account attempted access");

                SecurityContextHolder.clearContext();

                response.sendError(
                        HttpServletResponse.SC_FORBIDDEN,
                        "Account is inactive"
                );

                return;
            }

            // Always use the database role, not the JWT role
            String role = user.getRole()
                    .trim()
                    .toUpperCase(Locale.ROOT);

            if (role.startsWith("ROLE_")) {
                role = role.substring(5);
            }

            // First-login password restriction
            boolean mustChangePassword =
                    user.isMustChangePassword();

            String path = request.getServletPath();

            boolean isChangePasswordRequest =
                    CHANGE_PASSWORD_PATH.equals(path)
                            && "POST".equalsIgnoreCase(
                            request.getMethod());

            // Temporary-password customers cannot access
            // normal banking APIs
            if (mustChangePassword && !isChangePasswordRequest) {

                logger.warn(
                        "First-login password change required");

                SecurityContextHolder.clearContext();

                response.sendError(
                        HttpServletResponse.SC_FORBIDDEN,
                        "Please change your temporary password first"
                );

                return;
            }

            // Create authorities
            List<SimpleGrantedAuthority> authorities =
                    new ArrayList<>();

            authorities.add(
                    new SimpleGrantedAuthority("ROLE_" + role)
            );

            if (mustChangePassword) {

                authorities.add(
                        new SimpleGrantedAuthority(
                                "FIRST_LOGIN_REQUIRED")
                );
            }

            // Set Spring Security authentication
            if (SecurityContextHolder.getContext()
                    .getAuthentication() == null) {

                UsernamePasswordAuthenticationToken authentication =
                        new UsernamePasswordAuthenticationToken(
                                user.getUsername(),
                                null,
                                authorities
                        );

                authentication.setDetails(
                        new WebAuthenticationDetailsSource()
                                .buildDetails(request)
                );

                SecurityContextHolder.getContext()
                        .setAuthentication(authentication);

                logger.info(
                        "JWT AUTHENTICATED: role={}, firstLogin={}",
                        role,
                        mustChangePassword
                );
            }

        } catch (Exception exception) {

            logger.warn(
                    "JWT AUTHENTICATION FAILED: {}",
                    exception.getClass().getSimpleName()
            );

            SecurityContextHolder.clearContext();

            response.sendError(
                    HttpServletResponse.SC_UNAUTHORIZED,
                    "Invalid or expired authentication token"
            );

            return;
        }

        filterChain.doFilter(request, response);
    }
}
