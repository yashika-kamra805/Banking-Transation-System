
package com.banking.bankingtransactionsystem.auth;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {

    private final AppUserRepository appUserRepository;
    private final PasswordEncoder passwordEncoder;

    public AuthService(
            AppUserRepository appUserRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.appUserRepository = appUserRepository;
        this.passwordEncoder = passwordEncoder;
    }

    // ================= LOGIN =================

    public AppUser login(String username, String password) {

        if (username == null || username.isBlank()
                || password == null || password.isBlank()) {
            throw new BadCredentialsException(
                    "Invalid username or password"
            );
        }

        AppUser user = appUserRepository
                .findByUsername(username.trim())
                .orElseThrow(() ->
                        new BadCredentialsException(
                                "Invalid username or password"
                        )
                );

        if (!user.isActive()
                || !passwordEncoder.matches(
                password, user.getPasswordHash())) {
            throw new BadCredentialsException(
                    "Invalid username or password"
            );
        }

        return user;
    }

    // ================= SETUP TRANSACTION PIN =================

    public void setupTransactionPin(
            String username,
            String loginPassword,
            String pin,
            String confirmPin
    ) {

        if (username == null || loginPassword == null
                || pin == null || confirmPin == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "All fields are required"
            );
        }

        if (!pin.matches("\\d{4}")) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "PIN must contain exactly 4 digits"
            );
        }

        if (!pin.equals(confirmPin)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "PINs do not match"
            );
        }

        AppUser user = appUserRepository
                .findByUsername(username)
                .orElseThrow(() ->
                        new BadCredentialsException(
                                "Invalid credentials"
                        )
                );

        if (!user.isActive()) {
            throw new AccessDeniedException(
                    "Account is inactive"
            );
        }

        if (!"CUSTOMER".equalsIgnoreCase(user.getRole())) {
            throw new AccessDeniedException(
                    "Only customers can set a transaction PIN"
            );
        }

        if (!passwordEncoder.matches(
                loginPassword, user.getPasswordHash())) {
            throw new BadCredentialsException(
                    "Invalid login password"
            );
        }

        if (user.getTransactionPinHash() != null) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Transaction PIN is already configured"
            );
        }

        String pinHash = passwordEncoder.encode(pin);

        appUserRepository.updateTransactionPinHash(
                user.getUserId(),
                pinHash
        );
    }

    // ================= CHECK PIN STATUS =================

    public boolean isTransactionPinConfigured(String username) {

        AppUser user = appUserRepository
                .findByUsername(username)
                .orElseThrow(() ->
                        new BadCredentialsException("User not found")
                );

        return user.getTransactionPinHash() != null
                && !user.getTransactionPinHash().isBlank();
    }
}
