
package com.banking.bankingtransactionsystem.auth;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

public class PasswordHashGenerator {

    public static void main(String[] args) {

        BCryptPasswordEncoder encoder =
                new BCryptPasswordEncoder();

        String password = "Customer@123";

        String hashedPassword = encoder.encode(password);

        System.out.println("Generated Hash: " + hashedPassword);
    }
}
