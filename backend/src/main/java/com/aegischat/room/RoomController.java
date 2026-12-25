package com.aegischat.room;

import com.aegischat.common.dto.ChatMessageViewDto;
import com.aegischat.common.dto.RoomDtos.ChatRoomDto;
import com.aegischat.common.dto.RoomDtos.RoomMemberDto;
import com.aegischat.common.enums.FolderStatus;
import com.aegischat.common.enums.RoomType;
import com.aegischat.common.mapper.RoomMapper;
import com.aegischat.config.JwtTokenProvider.JwtClaims;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/**
 * REST Controller quản lý danh sách phòng chat, lịch sử tin nhắn đã lọc theo quyền và trạng thái thư mục thành viên.
 */
@RequiredArgsConstructor
@RestController
@RequestMapping("/api/v1/rooms")
public class RoomController {

    private final RoomService roomService;
    private final RoomMapper roomMapper;

    public record CreateRoomRequest(RoomType roomType, String name, List<UUID> memberIds) {}

    public record UpdateMemberStateRequest(FolderStatus folderStatus, Boolean isMuted) {}

    /** Liệt kê phòng chat theo thư mục ({@code INBOX}, {@code REQUEST}, {@code ARCHIVED}, {@code RESTRICTED}). */
    @GetMapping
    public ResponseEntity<List<ChatRoomDto>> listRooms(
            @AuthenticationPrincipal JwtClaims claims,
            @RequestParam(defaultValue = "INBOX") FolderStatus folder
    ) {
        return ResponseEntity.ok(roomService.listRoomDtos(claims.userId(), folder));
    }

    /** Tạo phòng 1-1 hoặc nhóm mới (yêu cầu thành viên nhóm đã là bạn bè ACCEPTED). */
    @PostMapping
    public ResponseEntity<ChatRoomDto> createRoom(
            @AuthenticationPrincipal JwtClaims claims,
            @RequestBody CreateRoomRequest req
    ) {
        var room = roomService.createRoom(claims.userId(), req.roomType(), req.name(), req.memberIds());
        return ResponseEntity.status(HttpStatus.CREATED).body(roomService.toRoomDtoForViewer(room, claims.userId()));
    }

    /** Lấy lịch sử tin nhắn mới nhất của phòng; URL media tự động bị redact với MINOR hoặc BLOCKED. */
    @GetMapping("/{roomId}/messages")
    public ResponseEntity<List<ChatMessageViewDto>> listMessages(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID roomId,
            @RequestParam(defaultValue = "50") int size
    ) {
        return ResponseEntity.ok(roomService.listMessages(roomId, claims.userId(), Math.min(100, Math.max(1, size))));
    }

    /** Cập nhật thư mục cá nhân hoặc trạng thái tắt thông báo của thành viên trong phòng. */
    @PatchMapping("/{roomId}/member-state")
    public ResponseEntity<RoomMemberDto> updateMemberState(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID roomId,
            @RequestBody UpdateMemberStateRequest req
    ) {
        var member = roomService.updateMemberState(roomId, claims.userId(), req.folderStatus(), req.isMuted());
        return ResponseEntity.ok(roomMapper.toRoomMemberDto(member));
    }
}
