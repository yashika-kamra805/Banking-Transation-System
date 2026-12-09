package com.banking.bankingtransactionsystem.auth;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService authService;
    private final JwtService jwtService;

    public AuthController(AuthService authService, JwtService jwtService) {
        this.authService = authService;
        this.jwtService = jwtService;
    }

    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@RequestBody LoginRequest request) {
        AppUser user = authService.login(request.getUsername(), request.getPassword());
        String token = jwtService.generateToken(user);
        LoginResponse response = new LoginResponse(
                user.getUsername(), user.getRole(), user.getCustomerId(),
                token, user.isMustChangePassword());
        return ResponseEntity.ok(response);
    }

    @PostMapping("/change-password")
    @PreAuthorize("hasRole('CUSTOMER')")
    public ResponseEntity<String> changePassword(
            @RequestBody ChangePasswordRequest request,
            Authentication authentication) {
        authService.changePassword(
                authentication.getName(), request.getCurrentPassword(),
                request.getNewPassword(), request.getConfirmPassword());
        return ResponseEntity.ok("Password changed successfully");
    }

    @PostMapping("/transaction-pin/setup")
    @PreAuthorize("hasRole('CUSTOMER')")
    public ResponseEntity<String> setupTransactionPin(
            @RequestBody TransactionPinSetupRequest request,
            Authentication authentication) {
        authService.setupTransactionPin(
                authentication.getName(), request.getLoginPassword(),
                request.getPin(), request.getConfirmPin());
        return ResponseEntity.ok("Transaction PIN configured successfully");
    }

    @GetMapping("/transaction-pin/status")
    @PreAuthorize("hasRole('CUSTOMER')")
    public ResponseEntity<Map<String, Boolean>> getTransactionPinStatus(
            Authentication authentication) {
        boolean configured = authService.isTransactionPinConfigured(authentication.getName());
        return ResponseEntity.ok(Map.of("configured", configured));
    }

    public static class ChangePasswordRequest {
        private String currentPassword;
        private String newPassword;
        private String confirmPassword;
        public String getCurrentPassword() { return currentPassword; }
        public void setCurrentPassword(String currentPassword) { this.currentPassword = currentPassword; }
        public String getNewPassword() { return newPassword; }
        public void setNewPassword(String newPassword) { this.newPassword = newPassword; }
        public String getConfirmPassword() { return confirmPassword; }
        public void setConfirmPassword(String confirmPassword) { this.confirmPassword = confirmPassword; }
    }

    public static class TransactionPinSetupRequest {
        private String loginPassword;
        private String pin;
        private String confirmPin;
        public String getLoginPassword() { return loginPassword; }
        public void setLoginPassword(String loginPassword) { this.loginPassword = loginPassword; }
        public String getPin() { return pin; }
        public void setPin(String pin) { this.pin = pin; }
        public String getConfirmPin() { return confirmPin; }
        public void setConfirmPin(String confirmPin) { this.confirmPin = confirmPin; }
    }
}
