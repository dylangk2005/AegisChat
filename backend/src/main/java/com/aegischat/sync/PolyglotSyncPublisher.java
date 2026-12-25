package com.aegischat.sync;

import com.aegischat.common.dto.PolyglotSyncEventDto;
import com.aegischat.config.RabbitMqConfig;
import lombok.RequiredArgsConstructor;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageBuilder;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

/**
 * Phát sự kiện {@link PolyglotSyncEventDto} vào hàng đợi {@code db.sync.queue} ngay sau khi transaction PostgreSQL commit.
 */
@RequiredArgsConstructor
@Service
public class PolyglotSyncPublisher {

    private final RabbitTemplate rabbitTemplate;
    private final ObjectMapper objectMapper;

    /** Serialize JSON bằng Jackson 3 và đẩy sang exchange {@code aegis.sync.exchange}. */
    public void publish(PolyglotSyncEventDto event) {
        byte[] bytes = objectMapper.writeValueAsBytes(event);
        Message msg = MessageBuilder.withBody(bytes)
                .setContentType(MessageProperties.CONTENT_TYPE_JSON)
                .build();
        rabbitTemplate.send(RabbitMqConfig.SYNC_EXCHANGE, RabbitMqConfig.RK_SYNC, msg);
    }
}
