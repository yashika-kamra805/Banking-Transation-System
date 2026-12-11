package com.banking.bankingtransactionsystem.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class EmailService {

    private final JavaMailSender mailSender;

    @Value("${app.mail.from:no-reply@finora.com}")
    private String fromEmail;

    public EmailService(JavaMailSender mailSender) {
        this.mailSender = mailSender;
    }

    public void sendCustomerCredentials(
            String customerEmail,
            String username,
            String temporaryPassword) {

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(fromEmail);
        message.setTo(customerEmail);
        message.setSubject("Your Finora Banking System Login Credentials");

        message.setText(
                "Dear Customer,\n\n" +
                        "Your Finora account has been created.\n\n" +
                        "Username: " + username + "\n" +
                        "Temporary Password: " + temporaryPassword + "\n\n" +
                        "Please log in and change your temporary password.\n\n" +
                        "Regards,\nFinora Banking System"
        );

        mailSender.send(message);
    }
}