
package com.banking.bankingtransactionsystem.service;

import com.banking.bankingtransactionsystem.auth.AppUserRepository;
import com.banking.bankingtransactionsystem.controller.CreateCustomerRequest;
import com.banking.bankingtransactionsystem.model.Customer;
import com.banking.bankingtransactionsystem.repository.CustomerRepository;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.security.SecureRandom;
import java.util.List;

@Service
public class CustomerService {

    private static final Logger logger =
            LoggerFactory.getLogger(CustomerService.class);

    private final CustomerRepository customerRepository;
    private final AppUserRepository appUserRepository;
    private final PasswordEncoder passwordEncoder;
    private final EmailService emailService;

    private static final String CHARACTERS =
            "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$";

    private static final SecureRandom RANDOM = new SecureRandom();

    public CustomerService(
            CustomerRepository customerRepository,
            AppUserRepository appUserRepository,
            PasswordEncoder passwordEncoder,
            EmailService emailService) {

        this.customerRepository = customerRepository;
        this.appUserRepository = appUserRepository;
        this.passwordEncoder = passwordEncoder;
        this.emailService = emailService;
    }

    /**
     * Registers a new customer and creates their login account.
     *
     * Customer and login details are saved in one database transaction.
     * The credentials email is sent only after the transaction commits.
     */
    @Transactional
    public void registerCustomer(CreateCustomerRequest request) {

        if (request == null) {
            throw new IllegalArgumentException(
                    "Customer request cannot be null");
        }

        String fullName = request.getFullName().trim();
        String email = request.getEmail().trim();
        String phone = request.getPhone().trim();
        String username = request.getUsername().trim();

        // Check whether customer email already exists.
        if (customerRepository.existsByEmail(email)) {
            throw new IllegalArgumentException(
                    "Customer email already exists");
        }

        // Check whether username already exists.
        if (appUserRepository.existsByUsername(username)) {
            throw new IllegalArgumentException(
                    "Username already exists. Please choose another username.");
        }

        // Generate a secure temporary password.
        String temporaryPassword = generateTemporaryPassword();

        // Create customer record.
        Customer customer = new Customer();

        customer.setFullName(fullName);
        customer.setEmail(email);
        customer.setPhone(phone);

        customer.setAddress(
                request.getAddress() == null
                        ? null
                        : request.getAddress().trim()
        );

        // Save customer in the database.
        Long customerId = customerRepository.save(customer);

        // Encode password before storing it.
        String passwordHash =
                passwordEncoder.encode(temporaryPassword);

        try {

            // Create customer login account.
            appUserRepository.createUser(
                    username,
                    passwordHash,
                    "CUSTOMER",
                    customerId,
                    true
            );

        } catch (DuplicateKeyException exception) {

            logger.warn(
                    "Duplicate customer login detected for username: {}",
                    username
            );

            throw new IllegalArgumentException(
                    "Username or customer login already exists.",
                    exception
            );
        }

        /*
         * Register an after-commit callback.
         *
         * This ensures the email is sent only after both
         * customer and login records have been committed.
         */
        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {

                    @Override
                    public void afterCommit() {

                        try {

                            emailService.sendCustomerCredentials(
                                    email,
                                    username,
                                    temporaryPassword
                            );

                        } catch (Exception exception) {

                            // Registration remains successful.
                            // Do not log the temporary password.
                            logger.error(
                                    "Customer registered, but credentials email " +
                                            "could not be delivered to: {}",
                                    email,
                                    exception
                            );
                        }
                    }
                }
        );

        logger.info(
                "Customer registered successfully. Customer ID: {}, Username: {}",
                customerId,
                username
        );
    }

    /**
     * Generates a cryptographically secure temporary password.
     *
     * @return generated temporary password
     */
    private String generateTemporaryPassword() {

        StringBuilder password = new StringBuilder();

        for (int i = 0; i < 12; i++) {

            int index = RANDOM.nextInt(CHARACTERS.length());

            password.append(CHARACTERS.charAt(index));
        }

        return password.toString();
    }

    /**
     * Retrieves all registered customers.
     */
    public List<Customer> getAllCustomers() {

        return customerRepository.findAll();
    }

    /**
     * Retrieves a customer using their customer ID.
     */
    public Customer getCustomerById(Long customerId) {

        return customerRepository.findById(customerId)
                .orElseThrow(() ->
                        new IllegalArgumentException(
                                "Customer not found with ID: " + customerId
                        )
                );
    }
}
