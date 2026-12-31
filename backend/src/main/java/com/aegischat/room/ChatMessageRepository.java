package com.aegischat.room;

import com.aegischat.common.document.ChatMessageDocument;
import com.aegischat.common.enums.MessageType;
import com.aegischat.common.enums.ModerationStatus;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.repository.Aggregation;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface ChatMessageRepository extends MongoRepository<ChatMessageDocument, String> {

    List<ChatMessageDocument> findByRoomIdOrderByCreatedAtDesc(String roomId, Pageable pageable);

    List<ChatMessageDocument> findByRoomIdAndMessageTypeInAndModerationStatusInOrderByCreatedAtDesc(
            String roomId,
            Collection<MessageType> types,
            Collection<ModerationStatus> statuses,
            Pageable pageable
    );

    @Aggregation(pipeline = {
            "{ '$match': { 'room_id': { '$in': ?0 } } }",
            "{ '$sort': { 'created_at': -1 } }",
            "{ '$group': { '_id': '$room_id', 'doc': { '$first': '$$ROOT' } } }",
            "{ '$replaceRoot': { 'newRoot': '$doc' } }"
    })
    List<ChatMessageDocument> findLatestMessagesByRoomIds(Collection<String> roomIds);

    long countByRoomIdAndSenderIdNot(String roomId, String senderId);

    long countByRoomIdAndSenderIdNotAndCreatedAtAfter(String roomId, String senderId, Instant after);
}
