
package com.banking.bankingtransactionsystem.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class EmailService {

    private static final Logger logger =
            LoggerFactory.getLogger(EmailService.class);

    private final JavaMailSender mailSender;

    @Value("${app.mail.from}")
    private String fromEmail;

    public EmailService(JavaMailSender mailSender) {
        this.mailSender = mailSender;
    }

    /**
     * Sends the newly registered customer's login credentials.
     *
     * @param customerEmail customer's registered email
     * @param username customer's login username
     * @param temporaryPassword generated temporary password
     */
    public void sendCustomerCredentials(
            String customerEmail,
            String username,
            String temporaryPassword) {

        if (customerEmail == null || customerEmail.isBlank()) {
            throw new IllegalArgumentException(
                    "Customer email cannot be empty");
        }

        if (username == null || username.isBlank()) {
            throw new IllegalArgumentException(
                    "Username cannot be empty");
        }

        SimpleMailMessage message = new SimpleMailMessage();

        message.setFrom(fromEmail);
        message.setTo(customerEmail);

        message.setSubject(
                "Your Finora Banking System Login Credentials");

        message.setText(
                "Dear Customer,\n\n" +
                        "Welcome to Finora Banking System!\n\n" +
                        "Your account has been successfully created.\n\n" +
                        "Your login details are:\n\n" +
                        "Username: " + username + "\n" +
                        "Temporary Password: " + temporaryPassword + "\n\n" +
                        "Please log in using these credentials and " +
                        "change your temporary password immediately.\n\n" +
                        "For security reasons, do not share your credentials.\n\n" +
                        "Regards,\n" +
                        "Finora Banking System"
        );

        try {
            mailSender.send(message);

            logger.info(
                    "Customer credentials email sent successfully to: {}",
                    customerEmail);

        } catch (MailException exception) {

            logger.error(
                    "Failed to send customer credentials email to: {}",
                    customerEmail,
                    exception);

            throw exception;
        }
    }
}
