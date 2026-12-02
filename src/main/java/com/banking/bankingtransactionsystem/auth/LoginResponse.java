
package com.banking.bankingtransactionsystem.auth;

public class LoginResponse {

    private String username;
    private String role;
    private Long customerId;
    private String token;
    private String tokenType;

    public LoginResponse() {
    }

    public LoginResponse(
            String username,
            String role,
            Long customerId,
            String token
    ) {
        this.username = username;
        this.role = role;
        this.customerId = customerId;
        this.token = token;
        this.tokenType = "Bearer";
    }

    public String getUsername() {
        return username;
    }

    public String getRole() {
        return role;
    }

    public Long getCustomerId() {
        return customerId;
    }

    public String getToken() {
        return token;
    }

    public String getTokenType() {
        return tokenType;
    }
}
