package com.aegischat.trust;

import com.aegischat.common.dto.RoomDtos.TrustScoreLogDto;
import com.aegischat.common.mapper.RoomMapper;
import com.aegischat.config.JwtTokenProvider.JwtClaims;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST Controller tra cứu lịch sử cộng/trừ điểm uy tín của tài khoản đang đăng nhập.
 */
@RequiredArgsConstructor
@RestController
@RequestMapping("/api/v1/users/me")
public class TrustScoreController {

    private final TrustScoreLogRepository logRepository;
    private final RoomMapper roomMapper;

    /** Trả về danh sách nhật ký điểm uy tín mới nhất trước để người dùng theo dõi minh bạch. */
    @GetMapping("/trust-history")
    public ResponseEntity<List<TrustScoreLogDto>> history(@AuthenticationPrincipal JwtClaims claims) {
        return ResponseEntity.ok(logRepository.findByUserIdOrderByCreatedAtDesc(claims.userId()).stream()
                .map(roomMapper::toTrustScoreLogDto)
                .toList());
    }
}
