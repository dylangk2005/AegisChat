package com.aegischat.auth;

import com.aegischat.common.exception.ApiException;
import com.aegischat.common.exception.ErrorCode;
import java.net.URI;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

/**
 * Xác thực Google ID Token thông qua endpoint {@code tokeninfo} của Google Identity Services.
 *
 * <p>Kiểm tra chặt {@code aud}, {@code iss}, {@code email_verified}, {@code exp}, {@code sub} và {@code email}
 * trước khi cho phép đăng nhập hoặc tạo tài khoản mới.
 */
@Slf4j
@Service
public class GoogleTokenVerifier {

    private static final Set<String> VALID_ISSUERS = Set.of("https://accounts.google.com", "accounts.google.com");

    public record GoogleIdentity(String sub, String email, String displayName, String pictureUrl) {}

    private final String googleClientId;
    private final RestClient restClient;

    public GoogleTokenVerifier(@Value("${aegis.google.client-id:}") String googleClientId) {
        this.googleClientId = googleClientId != null ? googleClientId.trim() : "";
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5_000);
        factory.setReadTimeout(8_000);
        this.restClient = RestClient.builder()
                .baseUrl("https://oauth2.googleapis.com")
                .requestFactory(factory)
                .build();
    }

    public boolean isEnabled() {
        return !googleClientId.isBlank();
    }

    public String getClientId() {
        return googleClientId;
    }

    @SuppressWarnings("unchecked")
    public GoogleIdentity verify(String idToken) {
        if (!isEnabled()) {
            throw new ApiException(ErrorCode.COMMON_BAD_REQUEST, "Chức năng đăng nhập bằng Google chưa được cấu hình.");
        }
        if (idToken == null || idToken.isBlank()) {
            throw invalidToken();
        }
        Map<String, Object> claims;
        try {
            claims = restClient.get()
                    .uri(uriBuilder -> uriBuilder.path("/tokeninfo").queryParam("id_token", idToken.trim()).build())
                    .retrieve()
                    .body(Map.class);
        } catch (Exception ex) {
            log.warn("Google tokeninfo verification failed: {}", ex.getMessage());
            throw invalidToken();
        }
        if (claims == null) {
            throw invalidToken();
        }

        String aud = str(claims.get("aud"));
        String iss = str(claims.get("iss"));
        String sub = str(claims.get("sub"));
        String email = str(claims.get("email")).toLowerCase();
        Object emailVerifiedRaw = claims.get("email_verified");
        boolean emailVerified = Boolean.TRUE.equals(emailVerifiedRaw) || "true".equalsIgnoreCase(str(emailVerifiedRaw));

        if (!googleClientId.equals(aud) || !VALID_ISSUERS.contains(iss) || !emailVerified || sub.isBlank() || email.isBlank()) {
            log.warn("Rejected Google token: audMatch={} iss={} emailVerified={}", googleClientId.equals(aud), iss, emailVerified);
            throw invalidToken();
        }

        String expRaw = str(claims.get("exp"));
        if (!expRaw.isBlank()) {
            try {
                long expEpoch = Long.parseLong(expRaw);
                if (expEpoch <= Instant.now().getEpochSecond()) {
                    throw invalidToken();
                }
            } catch (NumberFormatException ex) {
                throw invalidToken();
            }
        }

        String name = str(claims.get("name"));
        if (name.isBlank()) {
            name = email.contains("@") ? email.substring(0, email.indexOf('@')) : email;
        }
        if (name.length() > 50) {
            name = name.substring(0, 50).trim();
        }
        String pictureUrl = sanitizeGooglePictureUrl(str(claims.get("picture")));
        return new GoogleIdentity(sub, email, name, pictureUrl);
    }

    private static String sanitizeGooglePictureUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.isBlank()) {
            return null;
        }
        try {
            URI uri = URI.create(rawUrl);
            String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
            String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";
            if ("https".equals(scheme) && host.endsWith(".googleusercontent.com")) {
                return rawUrl;
            }
        } catch (IllegalArgumentException ignored) {
            // reject malformed URL
        }
        return null;
    }

    private static String str(Object value) {
        return value != null ? String.valueOf(value).trim() : "";
    }

    private static ApiException invalidToken() {
        return new ApiException(ErrorCode.AUTH_INVALID_CREDENTIALS, "Mã xác thực Google không hợp lệ hoặc đã hết hạn.");
    }
}
