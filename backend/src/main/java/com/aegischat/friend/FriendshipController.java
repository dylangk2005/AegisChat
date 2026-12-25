package com.aegischat.friend;

import com.aegischat.common.dto.RoomDtos.FriendshipDto;
import com.aegischat.common.mapper.RoomMapper;
import com.aegischat.config.JwtTokenProvider.JwtClaims;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/**
 * REST Controller quản lý lời mời kết bạn, chấp nhận/từ chối và hủy kết bạn.
 */
@RequiredArgsConstructor
@RestController
@RequestMapping("/api/v1/friends")
public class FriendshipController {

    private final FriendshipService friendshipService;
    private final RoomMapper roomMapper;

    public record CreateFriendRequest(@NotNull UUID addresseeId) {}

    /** Gửi lời mời kết bạn mới tới người dùng khác. */
    @PostMapping("/requests")
    public ResponseEntity<FriendshipDto> sendRequest(
            @AuthenticationPrincipal JwtClaims claims,
            @RequestBody CreateFriendRequest req
    ) {
        var entity = friendshipService.sendRequest(claims.userId(), req.addresseeId());
        return ResponseEntity.status(HttpStatus.CREATED).body(roomMapper.toFriendshipDto(entity));
    }

    /** Liệt kê danh sách bạn bè đã {@code ACCEPTED}. */
    @GetMapping
    public ResponseEntity<List<FriendshipDto>> listFriends(@AuthenticationPrincipal JwtClaims claims) {
        return ResponseEntity.ok(friendshipService.listFriends(claims.userId()).stream()
                .map(roomMapper::toFriendshipDto)
                .toList());
    }

    /** Liệt kê lời mời kết bạn theo chiều đến ({@code INCOMING}) hoặc đi ({@code OUTGOING}). */
    @GetMapping("/requests")
    public ResponseEntity<List<FriendshipDto>> listRequests(
            @AuthenticationPrincipal JwtClaims claims,
            @RequestParam(defaultValue = "INCOMING") String direction
    ) {
        return ResponseEntity.ok(friendshipService.listRequests(claims.userId(), direction).stream()
                .map(roomMapper::toFriendshipDto)
                .toList());
    }

    /** Chấp nhận lời mời kết bạn và tự động tạo phòng {@code DIRECT} giữa hai người. */
    @PostMapping("/requests/{friendshipId}/accept")
    public ResponseEntity<FriendshipDto> accept(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID friendshipId
    ) {
        return ResponseEntity.ok(roomMapper.toFriendshipDto(friendshipService.acceptRequest(friendshipId, claims.userId())));
    }

    /** Từ chối lời mời nhận được hoặc rút lại lời mời đã gửi. */
    @PostMapping("/requests/{friendshipId}/reject")
    public ResponseEntity<Void> reject(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID friendshipId
    ) {
        friendshipService.rejectOrCancel(friendshipId, claims.userId());
        return ResponseEntity.noContent().build();
    }

    /** Xóa quan hệ bạn bè với {@code friendUserId}. */
    @DeleteMapping("/{friendUserId}")
    public ResponseEntity<Void> unfriend(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID friendUserId
    ) {
        friendshipService.unfriend(claims.userId(), friendUserId);
        return ResponseEntity.noContent().build();
    }
}
