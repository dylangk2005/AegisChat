package com.aegischat;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Entry point for AegisChat v2.1 Core Backend (Java 25 LTS + Spring Boot 4.2.0).
 */
@SpringBootApplication
@EnableScheduling
public class AegisChatApplication {

    public static void main(String[] args) {
        SpringApplication.run(AegisChatApplication.class, args);
    }
}
