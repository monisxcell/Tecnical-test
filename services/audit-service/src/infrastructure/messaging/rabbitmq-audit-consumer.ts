import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import * as amqp from 'amqplib';
import {
  ConsumeAction,
  ConsumeMessageUseCase,
} from '../../application/use-cases/consume-message.use-case';
import { APP_CONFIG, AppConfig } from '../config/configuration';

export const DOMAIN_EVENTS_EXCHANGE = 'domain.events';
export const AUDIT_QUEUE = 'audit.events';
export const AUDIT_DLX = 'audit.events.dlx';
export const AUDIT_DLQ = 'audit.events.dlq';
export const AUDIT_RETRY_QUEUE = 'audit.events.retry';
export const RETRY_COUNT_HEADER = 'x-retry-count';

/** Minimal surface of an amqplib message used by the processor (testable). */
export interface ConsumedMessage {
  content: Buffer;
  properties: { headers?: Record<string, unknown> };
}

/**
 * Minimal surface of an amqplib confirm channel used by the processor
 * (testable). `sendToQueue` takes a confirm callback that the broker invokes
 * once the message is durably handled (publisher confirms, doc 5.4).
 */
export interface ConsumerChannel {
  ack(message: ConsumedMessage): void;
  nack(message: ConsumedMessage, allUpTo: boolean, requeue: boolean): void;
  sendToQueue(
    queue: string,
    content: Buffer,
    options: amqp.Options.Publish,
    callback: (err: Error | null) => void,
  ): boolean;
}

/** Minimal surface of the amqplib channel used to declare the topology. */
export interface TopologyChannel {
  assertExchange(
    exchange: string,
    type: string,
    options?: amqp.Options.AssertExchange,
  ): Promise<unknown>;
  assertQueue(
    queue: string,
    options?: amqp.Options.AssertQueue,
  ): Promise<unknown>;
  bindQueue(queue: string, source: string, pattern: string): Promise<unknown>;
  prefetch(count: number): Promise<unknown>;
}

/**
 * Consumes every domain event (binding `#` on the `domain.events` topic
 * exchange) and drives it through the ingestion pipeline (architecture doc 1.2 /
 * 3.2). Durable queues + persistent messages; competing consumers via prefetch
 * (doc 5.5).
 *
 * Reliability topology:
 *  - main queue `audit.events` dead-letters to `audit.events.dlx` -> `audit.events.dlq`;
 *  - a transient failure republishes the message to `audit.events.retry` with a
 *    per-message TTL (exponential backoff) and an incremented retry counter; on
 *    TTL expiry the retry queue dead-letters straight back to the main queue;
 *  - a poison/malformed message or an attempt that exhausts retries is nacked to
 *    the DLX so the main queue never blocks and no event is lost (doc 5.4).
 */
@Injectable()
export class RabbitMqAuditConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMqAuditConsumer.name);
  private connection?: amqp.ChannelModel;
  private channel?: amqp.ConfirmChannel;
  private connected = false;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly consume: ConsumeMessageUseCase,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.connect();
    } catch (err) {
      // Do not block startup if the broker is not ready yet; readiness stays
      // degraded and the health check reflects it.
      this.logger.warn(
        `RabbitMQ not reachable at startup: ${(err as Error).message}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.connected = false;
    try {
      await this.channel?.close();
      await this.connection?.close();
    } catch {
      // ignore shutdown errors
    }
  }

  isConnected(): boolean {
    return this.connected;
  }

  private async connect(): Promise<void> {
    this.connection = await amqp.connect(this.config.rabbitmqUrl);
    this.connection.on('close', () => {
      this.connected = false;
      this.channel = undefined;
      this.connection = undefined;
    });
    this.connection.on('error', (err) =>
      this.logger.warn(`RabbitMQ connection error: ${err.message}`),
    );

    // Confirm channel so retry republishes can await broker acknowledgement
    // before the original delivery is acked (no event loss, doc 5.4).
    const channel = await this.connection.createConfirmChannel();
    await this.setupTopology(channel);

    await channel.consume(AUDIT_QUEUE, (msg) => {
      if (!msg) return;
      void this.processMessage(channel, msg);
    });

    this.channel = channel;
    this.connected = true;
    this.logger.log(
      `Consuming "${AUDIT_QUEUE}" (binding "#" on "${DOMAIN_EVENTS_EXCHANGE}")`,
    );
  }

  /** Declares exchanges, queues, bindings and QoS. Extracted for unit tests. */
  async setupTopology(channel: TopologyChannel): Promise<void> {
    await channel.assertExchange(DOMAIN_EVENTS_EXCHANGE, 'topic', {
      durable: true,
    });
    await channel.assertExchange(AUDIT_DLX, 'fanout', { durable: true });

    // Dead-letter queue: terminal home for poison / exhausted messages. Bounded
    // length so poison messages cannot accumulate without limit (drops head on
    // overflow); operators inspect/reprocess from here.
    await channel.assertQueue(AUDIT_DLQ, {
      durable: true,
      maxLength: this.config.consumer.dlqMaxLength,
    });
    await channel.bindQueue(AUDIT_DLQ, AUDIT_DLX, '');

    // Main queue: receives every event and dead-letters to the DLX on nack.
    await channel.assertQueue(AUDIT_QUEUE, {
      durable: true,
      deadLetterExchange: AUDIT_DLX,
    });
    await channel.bindQueue(AUDIT_QUEUE, DOMAIN_EVENTS_EXCHANGE, '#');

    // Retry queue: on per-message TTL expiry, dead-letters back to the main
    // queue via the default exchange (routing key = queue name).
    await channel.assertQueue(AUDIT_RETRY_QUEUE, {
      durable: true,
      deadLetterExchange: '',
      deadLetterRoutingKey: AUDIT_QUEUE,
    });

    // Bound unacked window per consumer (competing consumers, doc 5.5).
    await channel.prefetch(this.config.consumer.prefetch);
  }

  /**
   * Handle a single delivery. Extracted and typed against minimal interfaces so
   * it can be unit-tested with fakes, without a live broker.
   */
  async processMessage(
    channel: ConsumerChannel,
    msg: ConsumedMessage,
  ): Promise<void> {
    const retryCount = this.readRetryCount(msg);
    try {
      const decision = await this.consume.handle(
        msg.content.toString('utf8'),
        retryCount,
      );

      switch (decision.action) {
        case ConsumeAction.Ack:
          channel.ack(msg);
          return;
        case ConsumeAction.Retry:
          await this.retryBranch(
            channel,
            msg,
            decision.retryCount ?? retryCount + 1,
          );
          return;
        case ConsumeAction.DeadLetter:
        default:
          // requeue=false -> routed to the queue's dead-letter exchange.
          channel.nack(msg, false, false);
          return;
      }
    } catch (err) {
      // Never let an unexpected error crash the consumer or block the queue.
      this.logger.error(
        `Unexpected error handling message: ${(err as Error).message}`,
      );
      channel.nack(msg, false, false);
    }
  }

  private async retryBranch(
    channel: ConsumerChannel,
    msg: ConsumedMessage,
    nextRetry: number,
  ): Promise<void> {
    try {
      // Wait for the broker to confirm the retry copy is durably enqueued
      // BEFORE acking the original, otherwise a broker failure between publish
      // and persist would silently drop the event (doc 5.4).
      await this.scheduleRetry(channel, msg, nextRetry);
      channel.ack(msg);
    } catch (err) {
      // The retry copy was not confirmed: requeue the original (requeue=true)
      // for redelivery instead of acking, so the event is not lost.
      this.logger.error(
        `Retry publish not confirmed; requeueing original: ${(err as Error).message}`,
      );
      channel.nack(msg, false, true);
    }
  }

  private scheduleRetry(
    channel: ConsumerChannel,
    msg: ConsumedMessage,
    nextRetry: number,
  ): Promise<void> {
    const delayMs = this.backoffFor(nextRetry);
    return new Promise<void>((resolve, reject) => {
      // With a confirm channel, awaiting the callback also absorbs backpressure:
      // the callback fires once the broker accepts the message even if the local
      // write buffer was full (sendToQueue returned false).
      channel.sendToQueue(
        AUDIT_RETRY_QUEUE,
        msg.content,
        {
          persistent: true,
          expiration: String(delayMs),
          headers: {
            ...(msg.properties.headers ?? {}),
            [RETRY_COUNT_HEADER]: nextRetry,
          },
        },
        (err) => (err ? reject(err) : resolve()),
      );
    });
  }

  /** Exponential backoff: base * 2^(attempt-1). */
  private backoffFor(attempt: number): number {
    const exponent = Math.max(0, attempt - 1);
    return this.config.consumer.retryBackoffMs * 2 ** exponent;
  }

  private readRetryCount(msg: ConsumedMessage): number {
    const raw = msg.properties.headers?.[RETRY_COUNT_HEADER];
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0) {
      return 0;
    }
    // Clamp to the configured budget so a forged header cannot inflate the
    // retry allowance; an out-of-range value simply lands at the DLQ threshold.
    return Math.min(n, this.config.consumer.maxRetries);
  }
}
