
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

    public AuthService(
            AppUserRepository appUserRepository,
            PasswordEncoder passwordEncoder) {

        this.appUserRepository = appUserRepository;
        this.passwordEncoder = passwordEncoder;
    }

    // ================= LOGIN =================

    public AppUser login(String username, String password) {

        if (username == null || username.isBlank()
                || password == null || password.isBlank()) {

            throw new BadCredentialsException(
                    "Invalid username or password");
        }

        AppUser user = appUserRepository.findByUsername(username.trim())
                .orElseThrow(() ->
                        new BadCredentialsException(
                                "Invalid username or password"));

        if (!user.isActive()
                || !passwordEncoder.matches(
                password, user.getPasswordHash())) {

            throw new BadCredentialsException(
                    "Invalid username or password");
        }

        // Return the user with mustChangePassword flag.
        // Login controller must use this flag when issuing JWT.

        return user;
    }

    // ================= CHANGE PASSWORD =================

    @Transactional
    public void changePassword(
            String username,
            String currentPassword,
            String newPassword,
            String confirmPassword) {

        if (username == null || username.isBlank()
                || currentPassword == null || currentPassword.isBlank()
                || newPassword == null || newPassword.isBlank()
                || confirmPassword == null || confirmPassword.isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "All password fields are required");
        }

        if (!newPassword.equals(confirmPassword)) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "New passwords do not match");
        }

        if (newPassword.length() < 8) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "New password must contain at least 8 characters");
        }

        AppUser user = appUserRepository
                .findByUsername(username.trim())
                .orElseThrow(() ->
                        new BadCredentialsException(
                                "Invalid credentials"));

        if (!user.isActive()) {
            throw new AccessDeniedException(
                    "Account is inactive");
        }

        if (!"CUSTOMER".equalsIgnoreCase(user.getRole())) {
            throw new AccessDeniedException(
                    "Only customers can change their password here");
        }

        if (!passwordEncoder.matches(
                currentPassword, user.getPasswordHash())) {

            throw new BadCredentialsException(
                    "Current password is incorrect");
        }

        if (passwordEncoder.matches(
                newPassword, user.getPasswordHash())) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "New password must be different from current password");
        }

        String newPasswordHash =
                passwordEncoder.encode(newPassword);

        // Update password and clear first-login flag
        appUserRepository.updatePasswordAndClearChangeFlag(
                user.getUserId(),
                newPasswordHash
        );
    }

    // ================= RESET TRANSACTION PIN =================

    @Transactional
    public void resetTransactionPin(
            String username,
            String loginPassword,
            String newPin,
            String confirmPin) {

        if (username == null || username.isBlank()
                || loginPassword == null || loginPassword.isBlank()
                || newPin == null || confirmPin == null) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "All fields are required");
        }

        AppUser user = appUserRepository
                .findByUsername(username.trim())
                .orElseThrow(() ->
                        new BadCredentialsException(
                                "Invalid credentials"));

        validateCustomerAccount(user);

        // Temporary password must be changed first
        if (user.isMustChangePassword()) {

            throw new AccessDeniedException(
                    "Please change your temporary password first");
        }

        if (!newPin.matches("\\d{4}")) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "PIN must contain exactly 4 digits");
        }

        if (!newPin.equals(confirmPin)) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "PINs do not match");
        }

        if (!passwordEncoder.matches(
                loginPassword, user.getPasswordHash())) {

            throw new BadCredentialsException(
                    "Invalid login password");
        }

        if (user.getTransactionPinHash() != null
                && passwordEncoder.matches(
                newPin, user.getTransactionPinHash())) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "New PIN must be different from your current PIN");
        }

        appUserRepository.updateTransactionPinHash(
                user.getUserId(),
                passwordEncoder.encode(newPin)
        );
    }

    // ================= SETUP TRANSACTION PIN =================

    @Transactional
    public void setupTransactionPin(
            String username,
            String loginPassword,
            String pin,
            String confirmPin) {

        if (username == null || username.isBlank()
                || loginPassword == null || loginPassword.isBlank()
                || pin == null || confirmPin == null) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "All fields are required");
        }

        AppUser user = appUserRepository
                .findByUsername(username.trim())
                .orElseThrow(() ->
                        new BadCredentialsException(
                                "Invalid credentials"));

        validateCustomerAccount(user);

        // Temporary password must be changed first
        if (user.isMustChangePassword()) {

            throw new AccessDeniedException(
                    "Please change your temporary password first");
        }

        if (!pin.matches("\\d{4}")) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "PIN must contain exactly 4 digits");
        }

        if (!pin.equals(confirmPin)) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "PINs do not match");
        }

        if (!passwordEncoder.matches(
                loginPassword, user.getPasswordHash())) {

            throw new BadCredentialsException(
                    "Invalid login password");
        }

        if (user.getTransactionPinHash() != null) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Transaction PIN is already configured");
        }

        appUserRepository.updateTransactionPinHash(
                user.getUserId(),
                passwordEncoder.encode(pin)
        );
    }

    // ================= CHECK TRANSACTION PIN =================

    public boolean isTransactionPinConfigured(String username) {

        AppUser user = appUserRepository
                .findByUsername(username.trim())
                .orElseThrow(() ->
                        new BadCredentialsException(
                                "User not found"));

        if (!user.isActive()) {
            throw new AccessDeniedException(
                    "Account is inactive");
        }

        if (user.isMustChangePassword()) {
            throw new AccessDeniedException(
                    "Please change your temporary password first");
        }

        return user.getTransactionPinHash() != null
                && !user.getTransactionPinHash().isBlank();
    }

    // ================= COMMON VALIDATION =================

    private void validateCustomerAccount(AppUser user) {

        if (!user.isActive()) {
            throw new AccessDeniedException(
                    "Account is inactive");
        }

        if (!"CUSTOMER".equalsIgnoreCase(user.getRole())) {
            throw new AccessDeniedException(
                    "Only customers can perform this operation");
        }
    }
}
