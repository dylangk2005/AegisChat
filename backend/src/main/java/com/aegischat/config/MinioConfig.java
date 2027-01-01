package com.aegischat.config;

import io.minio.MinioClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;

@Configuration
public class MinioConfig {

    @Bean
    @Primary
    public MinioClient minioClient(
            @Value("${aegis.minio.endpoint}") String endpoint,
            @Value("${aegis.minio.access-key}") String accessKey,
            @Value("${aegis.minio.secret-key}") String secretKey
    ) {
        return MinioClient.builder()
                .endpoint(endpoint)
                .credentials(accessKey, secretKey)
                .build();
    }

    /**
     * Client dùng riêng để ký presigned URL trả cho trình duyệt người dùng (tránh lộ hostname nội bộ Docker).
     * Khóa cứng {@code us-east-1} để ký SigV4 ngoại tuyến mà không gọi mạng tới {@code publicEndpoint} từ trong container.
     */
    @Bean("minioPresignClient")
    public MinioClient minioPresignClient(
            @Value("${aegis.minio.public-endpoint:${aegis.minio.endpoint}}") String publicEndpoint,
            @Value("${aegis.minio.access-key}") String accessKey,
            @Value("${aegis.minio.secret-key}") String secretKey
    ) {
        return MinioClient.builder()
                .endpoint(publicEndpoint)
                .region("us-east-1")
                .credentials(accessKey, secretKey)
                .build();
    }
}
