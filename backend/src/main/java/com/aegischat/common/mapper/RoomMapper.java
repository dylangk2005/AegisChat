package com.aegischat.common.mapper;

import com.aegischat.common.dto.RoomDtos.ChatRoomDto;
import com.aegischat.common.dto.RoomDtos.FriendshipDto;
import com.aegischat.common.dto.RoomDtos.RoomMemberDto;
import com.aegischat.common.dto.RoomDtos.TrustScoreLogDto;
import com.aegischat.common.entity.ChatRoomEntity;
import com.aegischat.common.entity.FriendshipEntity;
import com.aegischat.common.entity.RoomMemberEntity;
import com.aegischat.common.entity.TrustScoreLogEntity;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

/**
 * MapStruct mapper thuần cho phòng chat, kết bạn và nhật ký điểm uy tín.
 */
@Mapper(componentModel = "spring")
public interface RoomMapper {

    @Mapping(target = "peerUserId", ignore = true)
    @Mapping(target = "lastMessagePreview", ignore = true)
    @Mapping(target = "lastMessageAt", ignore = true)
    @Mapping(target = "lastMessageSenderId", ignore = true)
    @Mapping(target = "lastMessageSenderName", ignore = true)
    @Mapping(target = "lastMessageType", ignore = true)
    @Mapping(target = "lastMessageStatus", ignore = true)
    @Mapping(target = "peerMaxDeliveredAt", ignore = true)
    @Mapping(target = "peerMaxReadAt", ignore = true)
    @Mapping(target = "isMuted", ignore = true)
    @Mapping(target = "pinnedAt", ignore = true)
    @Mapping(target = "unreadCount", ignore = true)
    @Mapping(target = "markedUnread", ignore = true)
    @Mapping(target = "memberCount", ignore = true)
    @Mapping(target = "memberPreviews", ignore = true)
    ChatRoomDto toRoomDto(ChatRoomEntity entity);

    @Mapping(source = "muted", target = "isMuted")
    RoomMemberDto toRoomMemberDto(RoomMemberEntity entity);

    FriendshipDto toFriendshipDto(FriendshipEntity entity);

    TrustScoreLogDto toTrustScoreLogDto(TrustScoreLogEntity entity);
}
