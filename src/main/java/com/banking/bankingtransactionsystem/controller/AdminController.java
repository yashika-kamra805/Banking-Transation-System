
package com.banking.bankingtransactionsystem.controller;

import com.banking.bankingtransactionsystem.auth.AppUser;
import com.banking.bankingtransactionsystem.auth.AppUserRepository;
import com.banking.bankingtransactionsystem.auth.CreateCustomerUserRequest;
import com.banking.bankingtransactionsystem.model.Customer;
import com.banking.bankingtransactionsystem.repository.CustomerRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final AppUserRepository appUserRepository;
    private final CustomerRepository customerRepository;
    private final PasswordEncoder passwordEncoder;

    public AdminController(
            AppUserRepository appUserRepository,
            CustomerRepository customerRepository,
            PasswordEncoder passwordEncoder) {
        this.appUserRepository = appUserRepository;
        this.customerRepository = customerRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @GetMapping("/users")
    public List<Map<String, Object>> getAllUsers() {
        List<AppUser> users = appUserRepository.findAll();
        List<Map<String, Object>> response = new ArrayList<>();

        for (AppUser user : users) {
            Map<String, Object> userData = new LinkedHashMap<>();
            userData.put("userId", user.getUserId());
            userData.put("username", user.getUsername());
            userData.put("role", user.getRole());
            userData.put("customerId", user.getCustomerId());
            userData.put("active", user.isActive());
            userData.put("createdAt", user.getCreatedAt());
            response.add(userData);
        }

        return response;
    }

    @PostMapping("/users")
    public ResponseEntity<?> createCustomerUser(
            @RequestBody CreateCustomerUserRequest request) {

        if (request.getUsername() == null
                || request.getUsername().isBlank()
                || request.getPassword() == null
                || request.getPassword().length() < 12
                || request.getCustomerId() == null) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message",
                            "Provide a username, a password of at least 12 characters, and a customer ID."));
        }

        String username = request.getUsername().trim();

        if (appUserRepository.findByUsername(username).isPresent()) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", "Username already exists."));
        }

        Optional<Customer> customer =
                customerRepository.findById(request.getCustomerId());

        if (customer.isEmpty()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Customer does not exist."));
        }

        String passwordHash =
                passwordEncoder.encode(request.getPassword());

        try {
            Long userId = appUserRepository.createUser(
                    username,
                    passwordHash,
                    "CUSTOMER",
                    request.getCustomerId()
            );

            Map<String, Object> response = new LinkedHashMap<>();
            response.put("message", "Customer login created successfully.");
            response.put("userId", userId);
            response.put("username", username);
            response.put("role", "CUSTOMER");
            response.put("customerId", request.getCustomerId());

            return ResponseEntity.status(HttpStatus.CREATED).body(response);

        } catch (org.springframework.dao.DuplicateKeyException ex) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message",
                            "A login account already exists for this customer or username."));
        }
    }
}
