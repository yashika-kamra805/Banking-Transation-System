package com.banking.bankingtransactionsystem.service;

import com.banking.bankingtransactionsystem.auth.AppUserRepository;
import com.banking.bankingtransactionsystem.controller.CreateCustomerRequest;
import com.banking.bankingtransactionsystem.model.Customer;
import com.banking.bankingtransactionsystem.repository.CustomerRepository;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class CustomerService {

    private final CustomerRepository customerRepository;
    private final AppUserRepository appUserRepository;
    private final PasswordEncoder passwordEncoder;

    public CustomerService(CustomerRepository customerRepository,
                           AppUserRepository appUserRepository,
                           PasswordEncoder passwordEncoder) {
        this.customerRepository = customerRepository;
        this.appUserRepository = appUserRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public void registerCustomer(CreateCustomerRequest request) {
        String fullName = request.getFullName().trim();
        String email = request.getEmail().trim();
        String phone = request.getPhone().trim();
        String username = request.getUsername().trim();

        if (customerRepository.existsByEmail(email)) {
            throw new IllegalArgumentException("Customer email already exists");
        }
        if (appUserRepository.existsByUsername(username)) {
            throw new IllegalArgumentException("Username already exists. Please choose another username.");
        }

        Customer customer = new Customer();
        customer.setFullName(fullName);
        customer.setEmail(email);
        customer.setPhone(phone);
        customer.setAddress(request.getAddress() == null ? null : request.getAddress().trim());

        Long customerId = customerRepository.save(customer);
        String passwordHash = passwordEncoder.encode(request.getPassword());

        try {
            appUserRepository.createUser(username, passwordHash, "CUSTOMER", customerId);
        } catch (DuplicateKeyException ex) {
            // Runtime exception causes @Transactional to roll back the customer insert too.
            throw new IllegalArgumentException("Username or customer login already exists.", ex);
        }
    }

    public List<Customer> getAllCustomers() {
        return customerRepository.findAll();
    }

    public Customer getCustomerById(Long customerId) {
        return customerRepository.findById(customerId)
                .orElseThrow(() -> new IllegalArgumentException(
                        "Customer not found with ID: " + customerId));
    }
}
