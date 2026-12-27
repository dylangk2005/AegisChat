package com.aegischat.config;

import com.aegischat.auth.TokenRevocationService;
import com.aegischat.common.exception.ErrorCode;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Bộ lọc HTTP xác thực Access JWT trong header {@code Authorization: Bearer ...},
 * kiểm tra mốc thu hồi mật khẩu trên Redis và nạp quyền RBAC vào {@link SecurityContextHolder}.
 */
@RequiredArgsConstructor
@Component
public class JwtAuthFilter extends OncePerRequestFilter {

    public static final String AUTH_ERROR_CODE_ATTR = "aegis.auth.error_code";

    private final JwtTokenProvider jwtTokenProvider;
    private final TokenRevocationService tokenRevocationService;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            String token = header.substring(7);
            try {
                JwtTokenProvider.JwtClaims claims = jwtTokenProvider.parseAndVerify(token);
                boolean revoked = tokenRevocationService.isTokenRevoked(claims.userId(), claims.issuedAtMs());
                if (revoked) {
                    request.setAttribute(AUTH_ERROR_CODE_ATTR, ErrorCode.AUTH_SESSION_REVOKED);
                    SecurityContextHolder.clearContext();
                } else if ("access".equals(claims.type())) {
                    var auth = new UsernamePasswordAuthenticationToken(
                            claims,
                            null,
                            List.of(new SimpleGrantedAuthority("ROLE_" + claims.role().name()))
                    );
                    SecurityContextHolder.getContext().setAuthentication(auth);
                }
            } catch (Exception ignored) {
                SecurityContextHolder.clearContext();
            }
        }
        filterChain.doFilter(request, response);
    }
}
