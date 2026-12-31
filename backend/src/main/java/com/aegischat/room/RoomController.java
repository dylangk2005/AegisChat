package com.aegischat.room;

import com.aegischat.auth.AvatarService;
import com.aegischat.common.dto.ChatMessageViewDto;
import com.aegischat.common.dto.RoomDtos.ChatRoomDto;
import com.aegischat.common.dto.RoomDtos.RoomMemberDto;
import com.aegischat.common.dto.RoomDtos.RoomMemberProfileDto;
import com.aegischat.common.entity.RoomMemberEntity;
import com.aegischat.common.enums.FolderStatus;
import com.aegischat.common.enums.RoomType;
import com.aegischat.common.mapper.RoomMapper;
import com.aegischat.config.JwtTokenProvider.JwtClaims;
import com.aegischat.sync.MediaAccessFilterService;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/**
 * REST Controller quản lý danh sách phòng chat, lịch sử tin nhắn đã lọc theo quyền và trạng thái thư mục thành viên.
 */
@RequiredArgsConstructor
@RestController
@RequestMapping("/api/v1/rooms")
public class RoomController {

    private final RoomService roomService;
    private final RoomMapper roomMapper;
    private final SimpMessagingTemplate messagingTemplate;

    public record CreateRoomRequest(RoomType roomType, String name, List<UUID> memberIds) {}

    public record UpdateMemberStateRequest(
            FolderStatus folderStatus,
            Boolean isMuted,
            Boolean isPinned,
            Boolean markedUnread
    ) {}

    public record AddMembersRequest(List<UUID> memberIds) {}

    public record TransferOwnerRequest(UUID newOwnerId) {}

    public record UpdateRoomRequest(String name, String themeColor) {}

    public record UpdateNicknameRequest(String nickname) {}

    /** Liệt kê phòng chat theo thư mục ({@code INBOX}, {@code REQUEST}, {@code ARCHIVED}, {@code RESTRICTED}). */
    @GetMapping
    public ResponseEntity<List<ChatRoomDto>> listRooms(
            @AuthenticationPrincipal JwtClaims claims,
            @RequestParam(defaultValue = "INBOX") FolderStatus folder
    ) {
        return ResponseEntity.ok(roomService.listRoomDtos(claims.userId(), folder));
    }

    /** Tìm kiếm phòng chat của người dùng (bao gồm cả nhóm/đoạn chat đã ẩn sau khi xóa). */
    @GetMapping("/search")
    public ResponseEntity<List<ChatRoomDto>> searchRooms(
            @AuthenticationPrincipal JwtClaims claims,
            @RequestParam(defaultValue = "") String q
    ) {
        return ResponseEntity.ok(roomService.searchRoomsForUser(claims.userId(), q));
    }

    /** Liệt kê các nhóm chung giữa người dùng hiện tại và một người dùng khác. */
    @GetMapping("/mutual/{targetUserId}")
    public ResponseEntity<List<ChatRoomDto>> listMutualGroups(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID targetUserId
    ) {
        return ResponseEntity.ok(roomService.listMutualGroups(claims.userId(), targetUserId));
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

    /** Cấp link tải xuống MinIO gắn header Content-Disposition: attachment cho phương tiện hợp lệ. */
    @GetMapping("/{roomId}/messages/{messageId}/download-url")
    public ResponseEntity<MediaAccessFilterService.DownloadLink> getMessageDownloadUrl(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID roomId,
            @PathVariable String messageId
    ) {
        return ResponseEntity.ok(roomService.getMessageDownloadLink(roomId, messageId, claims.userId()));
    }

    /** Lấy danh sách thành viên thật của phòng (Chủ phòng lên đầu). */
    @GetMapping("/{roomId}/members")
    public ResponseEntity<List<RoomMemberProfileDto>> listMembers(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID roomId
    ) {
        return ResponseEntity.ok(roomService.listRoomMembers(roomId, claims.userId()));
    }

    /** Thêm bạn bè ACCEPTED vào phòng nhóm (Kiểu 1: mọi thành viên nhóm đều có thể mời bạn của mình). */
    @PostMapping("/{roomId}/members")
    public ResponseEntity<List<RoomMemberProfileDto>> addMembers(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID roomId,
            @RequestBody AddMembersRequest req
    ) {
        return ResponseEntity.ok(roomService.addGroupMembers(roomId, claims.userId(), req.memberIds()));
    }

    /** Mời thành viên ra khỏi phòng nhóm (chỉ Trưởng phòng OWNER). */
    @DeleteMapping("/{roomId}/members/{targetUserId}")
    public ResponseEntity<List<RoomMemberProfileDto>> removeMember(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID roomId,
            @PathVariable UUID targetUserId
    ) {
        return ResponseEntity.ok(roomService.removeGroupMember(roomId, claims.userId(), targetUserId));
    }

    /** Chuyển quyền Trưởng phòng cho một thành viên khác trong nhóm. */
    @PostMapping("/{roomId}/transfer-owner")
    public ResponseEntity<List<RoomMemberProfileDto>> transferOwner(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID roomId,
            @RequestBody TransferOwnerRequest req
    ) {
        return ResponseEntity.ok(roomService.transferGroupOwner(roomId, claims.userId(), req.newOwnerId()));
    }

    /** Cập nhật tên nhóm và/hoặc màu chủ đề đoạn chat. */
    @PatchMapping("/{roomId}")
    public ResponseEntity<ChatRoomDto> updateRoom(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID roomId,
            @RequestBody UpdateRoomRequest req
    ) {
        return ResponseEntity.ok(roomService.updateRoomMetadata(roomId, claims.userId(), req.name(), req.themeColor()));
    }

    /** Tải ảnh nhóm mới sau khi kiểm duyệt AI đạt SAFE. */
    @PostMapping(value = "/{roomId}/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ChatRoomDto> uploadGroupAvatar(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID roomId,
            @RequestPart("file") MultipartFile file
    ) {
        return ResponseEntity.ok(roomService.uploadGroupAvatar(roomId, claims.userId(), file));
    }

    /** Xóa ảnh nhóm để quay về avatar ghép động. */
    @DeleteMapping("/{roomId}/avatar")
    public ResponseEntity<ChatRoomDto> deleteGroupAvatar(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID roomId
    ) {
        return ResponseEntity.ok(roomService.deleteGroupAvatar(roomId, claims.userId()));
    }

    /** Phục vụ ảnh nhóm SAFE trực tiếp cho thẻ {@code <img>}. */
    @GetMapping("/{roomId}/avatar")
    public ResponseEntity<byte[]> getGroupAvatar(@PathVariable UUID roomId) {
        AvatarService.AvatarBinary binary = roomService.loadGroupAvatar(roomId);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(binary.contentType()))
                .cacheControl(CacheControl.maxAge(1, TimeUnit.HOURS).cachePublic())
                .body(binary.bytes());
    }

    /** Đặt hoặc xóa biệt danh thành viên trong đoạn chat. */
    @PatchMapping("/{roomId}/members/{targetUserId}/nickname")
    public ResponseEntity<List<RoomMemberProfileDto>> updateNickname(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID roomId,
            @PathVariable UUID targetUserId,
            @RequestBody UpdateNicknameRequest req
    ) {
        return ResponseEntity.ok(roomService.updateMemberNickname(roomId, claims.userId(), targetUserId, req.nickname()));
    }

    /** Rời phòng nhóm thật (tự động chuyển quyền nếu Trưởng phòng rời đi). */
    @PostMapping("/{roomId}/leave")
    public ResponseEntity<Void> leaveGroup(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID roomId
    ) {
        roomService.leaveGroup(roomId, claims.userId());
        return ResponseEntity.noContent().build();
    }

    /** Đánh dấu Đã xem cho phòng hiện tại và phát RECEIPT_UPDATED cho các thành viên. */
    @PostMapping("/{roomId}/read")
    public ResponseEntity<Void> markRoomRead(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID roomId
    ) {
        roomService.markRead(roomId, claims.userId()).ifPresent(this::broadcastReceipt);
        return ResponseEntity.noContent().build();
    }

    /** Đánh dấu Đã nhận hàng loạt cho mọi phòng INBOX / ARCHIVED khi người dùng mở lại app. */
    @PostMapping("/ack-delivered")
    public ResponseEntity<Void> ackDeliveredAll(@AuthenticationPrincipal JwtClaims claims) {
        for (RoomMemberEntity updated : roomService.markAllActiveRoomsDelivered(claims.userId())) {
            broadcastReceipt(updated);
        }
        return ResponseEntity.noContent().build();
    }

    private void broadcastReceipt(RoomMemberEntity member) {
        Map<String, Object> event = RoomService.buildReceiptEvent(member);
        messagingTemplate.convertAndSend("/topic/room." + member.getRoomId(), (Object) event);
        for (UUID memberId : roomService.listRoomMemberIds(member.getRoomId())) {
            messagingTemplate.convertAndSendToUser(memberId.toString(), "/queue/room-events", (Object) event);
        }
    }

    /** Xóa đoạn chat ở phía người dùng hiện tại (không xóa cứng MongoDB). */
    @PostMapping("/{roomId}/clear")
    public ResponseEntity<Void> clearRoom(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID roomId
    ) {
        roomService.clearRoomForUser(roomId, claims.userId());
        return ResponseEntity.noContent().build();
    }

    /** Mở lại đoạn chat/nhóm đã ẩn khỏi cột trái (giữ nguyên mốc xóa lịch sử cũ). */
    @PostMapping("/{roomId}/reopen")
    public ResponseEntity<ChatRoomDto> reopenRoom(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID roomId
    ) {
        return ResponseEntity.ok(roomService.reopenRoomForUser(roomId, claims.userId()));
    }

    /** Cập nhật thư mục cá nhân, tắt thông báo hoặc ghim lên đầu cho thành viên trong phòng. */
    @PatchMapping("/{roomId}/member-state")
    public ResponseEntity<RoomMemberDto> updateMemberState(
            @AuthenticationPrincipal JwtClaims claims,
            @PathVariable UUID roomId,
            @RequestBody UpdateMemberStateRequest req
    ) {
        var member = roomService.updateMemberState(
                roomId, claims.userId(), req.folderStatus(), req.isMuted(), req.isPinned(), req.markedUnread()
        );
        return ResponseEntity.ok(roomMapper.toRoomMemberDto(member));
    }
}
