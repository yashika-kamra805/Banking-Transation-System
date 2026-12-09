package com.banking.bankingtransactionsystem.auth;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {
    private final AppUserRepository appUserRepository;
    private final PasswordEncoder passwordEncoder;

    public AuthService(AppUserRepository appUserRepository, PasswordEncoder passwordEncoder) {
        this.appUserRepository = appUserRepository;
        this.passwordEncoder = passwordEncoder;
    }

    public AppUser login(String username, String password) {
        if (username == null || username.isBlank() || password == null || password.isBlank()) {
            throw new BadCredentialsException("Invalid username or password");
        }

        AppUser user = appUserRepository.findByUsername(username.trim())
                .orElseThrow(() -> new BadCredentialsException("Invalid username or password"));

        if (!user.isActive() || !passwordEncoder.matches(password, user.getPasswordHash())) {
            throw new BadCredentialsException("Invalid username or password");
        }
        return user;
    }

    @Transactional
    public void changePassword(String username, String currentPassword,
                               String newPassword, String confirmPassword) {
        if (username == null || currentPassword == null || newPassword == null
                || confirmPassword == null || currentPassword.isBlank()
                || newPassword.isBlank() || confirmPassword.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "All password fields are required");
        }
        if (!newPassword.equals(confirmPassword)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "New passwords do not match");
        }
        if (newPassword.length() < 8) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "New password must contain at least 8 characters");
        }

        AppUser user = appUserRepository.findByUsername(username)
                .orElseThrow(() -> new BadCredentialsException("Invalid credentials"));
        if (!user.isActive()) throw new AccessDeniedException("Account is inactive");
        if (!"CUSTOMER".equalsIgnoreCase(user.getRole())) {
            throw new AccessDeniedException("Only customers can change their password here");
        }
        if (!passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            throw new BadCredentialsException("Current password is incorrect");
        }
        if (passwordEncoder.matches(newPassword, user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "New password must be different from current password");
        }

        appUserRepository.updatePasswordAndClearChangeFlag(
                user.getUserId(), passwordEncoder.encode(newPassword));
    }

    public void setupTransactionPin(String username, String loginPassword,
                                    String pin, String confirmPin) {
        if (username == null || loginPassword == null || pin == null || confirmPin == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "All fields are required");
        }
        if (!pin.matches("\\d{4}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "PIN must contain exactly 4 digits");
        }
        if (!pin.equals(confirmPin)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "PINs do not match");
        }

        AppUser user = appUserRepository.findByUsername(username)
                .orElseThrow(() -> new BadCredentialsException("Invalid credentials"));
        if (!user.isActive()) throw new AccessDeniedException("Account is inactive");
        if (!"CUSTOMER".equalsIgnoreCase(user.getRole())) {
            throw new AccessDeniedException("Only customers can set a transaction PIN");
        }
        if (!passwordEncoder.matches(loginPassword, user.getPasswordHash())) {
            throw new BadCredentialsException("Invalid login password");
        }
        if (user.getTransactionPinHash() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Transaction PIN is already configured");
        }
        appUserRepository.updateTransactionPinHash(
                user.getUserId(), passwordEncoder.encode(pin));
    }

    public boolean isTransactionPinConfigured(String username) {
        AppUser user = appUserRepository.findByUsername(username)
                .orElseThrow(() -> new BadCredentialsException("User not found"));
        return user.getTransactionPinHash() != null && !user.getTransactionPinHash().isBlank();
    }
}
