package com.aegischat.presence;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * API truy vấn nhanh trạng thái Online/Offline và {@code lastSeenAt} của danh sách người dùng.
 */
@RestController
@RequestMapping("/api/v1/presence")
@RequiredArgsConstructor
public class PresenceController {

    public record QueryPresenceRequest(List<UUID> userIds) {}

    private final PresenceService presenceService;

    @PostMapping("/query")
    public ResponseEntity<Map<UUID, PresenceService.PresenceStatus>> query(
            @RequestBody(required = false) QueryPresenceRequest request
    ) {
        List<UUID> ids = (request != null && request.userIds() != null) ? request.userIds() : List.of();
        return ResponseEntity.ok(presenceService.queryStatuses(ids));
    }
}
