import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import * as amqp from 'amqplib';
import { EventPublisher } from '../../application/ports/event-publisher.port';
import { DomainEvent } from '../../domain/events/domain-event';
import { APP_CONFIG, AppConfig } from '../config/configuration';

export const DOMAIN_EVENTS_EXCHANGE = 'domain.events';
export const DOMAIN_EVENTS_DLX = 'domain.events.dlx';

/**
 * Publishes domain events to the `domain.events` topic exchange using publisher
 * confirms and persistent messages (architecture doc 1.2 / 5.4). Connection is
 * established lazily and re-established on demand; a failure to publish is
 * surfaced to the caller, which treats auditing as best-effort.
 */
@Injectable()
export class RabbitMqEventPublisher
  implements EventPublisher, OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(RabbitMqEventPublisher.name);
  private connection?: amqp.ChannelModel;
  private channel?: amqp.ConfirmChannel;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.connect();
    } catch (err) {
      // Do not block startup if the broker is not ready yet; publishing will
      // retry the connection on the next call.
      this.logger.warn(
        `RabbitMQ not reachable at startup: ${(err as Error).message}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.channel?.close();
      await this.connection?.close();
    } catch {
      // ignore shutdown errors
    }
  }

  async publish(routingKey: string, event: DomainEvent<unknown>): Promise<void> {
    const channel = await this.ensureChannel();
    const body = Buffer.from(JSON.stringify(event));
    await new Promise<void>((resolve, reject) => {
      channel.publish(
        DOMAIN_EVENTS_EXCHANGE,
        routingKey,
        body,
        {
          contentType: 'application/json',
          persistent: true,
          messageId: event.eventId,
          timestamp: Date.now(),
          type: event.eventType,
        },
        (err) => (err ? reject(err) : resolve()),
      );
    });
  }

  private async ensureChannel(): Promise<amqp.ConfirmChannel> {
    if (this.channel) return this.channel;
    await this.connect();
    if (!this.channel) {
      throw new Error('RabbitMQ channel is not available');
    }
    return this.channel;
  }

  private async connect(): Promise<void> {
    this.connection = await amqp.connect(this.config.rabbitmqUrl);
    this.connection.on('close', () => {
      this.channel = undefined;
      this.connection = undefined;
    });
    this.connection.on('error', (err) =>
      this.logger.warn(`RabbitMQ connection error: ${err.message}`),
    );

    const channel = await this.connection.createConfirmChannel();
    await channel.assertExchange(DOMAIN_EVENTS_EXCHANGE, 'topic', {
      durable: true,
    });
    await channel.assertExchange(DOMAIN_EVENTS_DLX, 'topic', {
      durable: true,
    });
    this.channel = channel;
    this.logger.log(
      `Connected to RabbitMQ; exchange "${DOMAIN_EVENTS_EXCHANGE}" ready`,
    );
  }
}
