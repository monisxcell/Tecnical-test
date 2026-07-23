import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import * as amqp from 'amqplib';
import {
  ProvisionAction,
  ProvisionUserUseCase,
} from '../../application/use-cases/provision-user.use-case';
import { APP_CONFIG, AppConfig } from '../config/configuration';

export const DOMAIN_EVENTS_EXCHANGE = 'domain.events';
export const CREDENTIAL_REGISTERED_KEY = 'auth.credential.registered';
export const PROVISIONING_QUEUE = 'user.provisioning';
export const PROVISIONING_DLX = 'user.provisioning.dlx';
export const PROVISIONING_DLQ = 'user.provisioning.dlq';

/** Minimal surface of an amqplib message used by the processor (testable). */
export interface ConsumedMessage {
  content: Buffer;
}

/** Minimal surface of the confirm channel used to ack/nack a delivery. */
export interface ConsumerChannel {
  ack(message: ConsumedMessage): void;
  nack(message: ConsumedMessage, allUpTo: boolean, requeue: boolean): void;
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
 * Binds a durable queue (`user.provisioning`) to `auth.credential.registered` on
 * the `domain.events` topic exchange and provisions the user profile for each
 * event (Hueco 1). Reliability topology (architecture doc 5.4):
 *  - the queue dead-letters to `user.provisioning.dlx` -> `user.provisioning.dlq`;
 *  - an unrecoverable/poison message is nacked (requeue=false) to the DLX;
 *  - a transient failure is nacked with requeue=true for redelivery;
 *  - a success (or an idempotent "already provisioned") is acked.
 *
 * The AMQP concern lives here; the decision logic is the framework-free
 * {@link ProvisionUserUseCase}.
 */
@Injectable()
export class RabbitMqProvisioningConsumer
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(RabbitMqProvisioningConsumer.name);
  private connection?: amqp.ChannelModel;
  private channel?: amqp.Channel;
  private connected = false;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly provision: ProvisionUserUseCase,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.connect();
    } catch (err) {
      // Do not block startup if the broker is not ready yet; publishing services
      // retain the event in the durable queue until this consumer connects.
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

    const channel = await this.connection.createChannel();
    await this.setupTopology(channel);

    await channel.consume(PROVISIONING_QUEUE, (msg) => {
      if (!msg) return;
      void this.processMessage(channel, msg);
    });

    this.channel = channel;
    this.connected = true;
    this.logger.log(
      `Consuming "${PROVISIONING_QUEUE}" (binding "${CREDENTIAL_REGISTERED_KEY}" on "${DOMAIN_EVENTS_EXCHANGE}")`,
    );
  }

  /** Declares exchanges, queues, bindings and QoS. Extracted for unit tests. */
  async setupTopology(channel: TopologyChannel): Promise<void> {
    await channel.assertExchange(DOMAIN_EVENTS_EXCHANGE, 'topic', {
      durable: true,
    });
    await channel.assertExchange(PROVISIONING_DLX, 'fanout', { durable: true });

    // Dead-letter queue: terminal home for poison / unprovisionable messages.
    await channel.assertQueue(PROVISIONING_DLQ, { durable: true });
    await channel.bindQueue(PROVISIONING_DLQ, PROVISIONING_DLX, '');

    // Main queue: dead-letters to the DLX on nack(requeue=false).
    await channel.assertQueue(PROVISIONING_QUEUE, {
      durable: true,
      deadLetterExchange: PROVISIONING_DLX,
    });
    await channel.bindQueue(
      PROVISIONING_QUEUE,
      DOMAIN_EVENTS_EXCHANGE,
      CREDENTIAL_REGISTERED_KEY,
    );

    await channel.prefetch(this.config.consumer.prefetch);
  }

  /**
   * Handle a single delivery. Typed against minimal interfaces so it can be
   * unit-tested with fakes, without a live broker.
   */
  async processMessage(
    channel: ConsumerChannel,
    msg: ConsumedMessage,
  ): Promise<void> {
    try {
      const decision = await this.provision.handle(msg.content.toString('utf8'));
      switch (decision.action) {
        case ProvisionAction.Ack:
          channel.ack(msg);
          return;
        case ProvisionAction.Retry:
          // requeue=true -> redelivered for another attempt.
          channel.nack(msg, false, true);
          return;
        case ProvisionAction.DeadLetter:
        default:
          // requeue=false -> routed to the queue's dead-letter exchange.
          channel.nack(msg, false, false);
          return;
      }
    } catch (err) {
      // Never let an unexpected error crash the consumer or block the queue.
      this.logger.error(
        `Unexpected error handling provisioning message: ${(err as Error).message}`,
      );
      channel.nack(msg, false, false);
    }
  }
}
