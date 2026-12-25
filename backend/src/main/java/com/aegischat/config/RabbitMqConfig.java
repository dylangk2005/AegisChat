package com.aegischat.config;

import org.springframework.amqp.core.DirectExchange;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * RabbitMQ exchanges and durable queues matching ``infra/rabbitmq/definitions.json`` (L1-03).
 */
@Configuration
public class RabbitMqConfig {

    public static final String MOD_EXCHANGE = "aegis.mod.exchange";
    public static final String SYNC_EXCHANGE = "aegis.sync.exchange";
    public static final String DLX_EXCHANGE = "aegis.dlx";

    public static final String IMAGE_QUEUE = "moderation.image.queue";
    public static final String VIDEO_QUEUE = "moderation.video.queue";
    public static final String RESULT_QUEUE = "moderation.result.queue";
    public static final String DB_SYNC_QUEUE = "db.sync.queue";

    public static final String RK_IMAGE = "mod.image";
    public static final String RK_VIDEO = "mod.video";
    public static final String RK_RESULT = "mod.result";
    public static final String RK_SYNC = "sync.mongo";

    @Bean
    public DirectExchange modExchange() {
        return new DirectExchange(MOD_EXCHANGE, true, false);
    }

    @Bean
    public DirectExchange syncExchange() {
        return new DirectExchange(SYNC_EXCHANGE, true, false);
    }

    @Bean
    public Queue resultQueue() {
        return QueueBuilder.durable(RESULT_QUEUE)
                .withArgument("x-dead-letter-exchange", DLX_EXCHANGE)
                .withArgument("x-dead-letter-routing-key", "dlq.mod")
                .build();
    }

    @Bean
    public Queue dbSyncQueue() {
        return QueueBuilder.durable(DB_SYNC_QUEUE)
                .withArgument("x-dead-letter-exchange", DLX_EXCHANGE)
                .withArgument("x-dead-letter-routing-key", "dlq.sync")
                .build();
    }
}
