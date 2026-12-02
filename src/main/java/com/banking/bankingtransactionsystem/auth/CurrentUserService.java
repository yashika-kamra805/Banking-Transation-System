
package com.banking.bankingtransactionsystem.auth;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

@Service
public class CurrentUserService {

    private final AppUserRepository appUserRepository;

    public CurrentUserService(AppUserRepository appUserRepository) {
        this.appUserRepository = appUserRepository;
    }

    public AppUser getCurrentUser() {
        Authentication authentication =
                SecurityContextHolder.getContext().getAuthentication();

        if (authentication == null
                || !authentication.isAuthenticated()
                || authentication.getPrincipal().equals("anonymousUser")) {
            throw new IllegalStateException("User is not authenticated.");
        }

        String username = authentication.getName();

        return appUserRepository.findByUsername(username)
                .orElseThrow(() ->
                        new IllegalStateException("Authenticated user not found."));
    }

    public Long getCurrentCustomerId() {
        AppUser user = getCurrentUser();

        if (!"CUSTOMER".equals(user.getRole())
                || user.getCustomerId() == null) {
            throw new IllegalStateException(
                    "This account is not linked to a customer.");
        }

        return user.getCustomerId();
    }
}
