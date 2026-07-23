import * as amqp from 'amqplib';
import { DomainEvent } from '../../domain/events/domain-event';
import { AppConfig } from '../config/configuration';
import {
  DOMAIN_EVENTS_EXCHANGE,
  RabbitMqEventPublisher,
} from './rabbitmq-event-publisher';

jest.mock('amqplib');

const config = {
  rabbitmqUrl: 'amqp://guest:guest@localhost:5672',
} as AppConfig;

const event: DomainEvent<unknown> = {
  eventId: 'e1',
  eventType: 'auth.login.succeeded',
  occurredAt: new Date().toISOString(),
  producer: 'auth-service',
  version: 1,
  actor: { userId: 'u1', ip: null },
  payload: { userId: 'u1' },
  traceId: 't1',
};

describe('RabbitMqEventPublisher', () => {
  const assertExchange = jest.fn().mockResolvedValue(undefined);
  const publish = jest.fn(
    (
      _ex: string,
      _rk: string,
      _content: Buffer,
      _opts: unknown,
      cb: (err: unknown) => void,
    ) => cb(null),
  );
  const channel = { assertExchange, publish, close: jest.fn() };
  const connection = {
    createConfirmChannel: jest.fn().mockResolvedValue(channel),
    on: jest.fn(),
    close: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (amqp.connect as jest.Mock).mockResolvedValue(connection);
  });

  it('connects on init and asserts the topic exchange', async () => {
    const sut = new RabbitMqEventPublisher(config);
    await sut.onModuleInit();
    expect(amqp.connect).toHaveBeenCalledWith(config.rabbitmqUrl);
    expect(assertExchange).toHaveBeenCalledWith(
      DOMAIN_EVENTS_EXCHANGE,
      'topic',
      { durable: true },
    );
  });

  it('publishes a persistent message with the routing key', async () => {
    const sut = new RabbitMqEventPublisher(config);
    await sut.onModuleInit();
    await sut.publish('auth.login.succeeded', event);

    expect(publish).toHaveBeenCalledWith(
      DOMAIN_EVENTS_EXCHANGE,
      'auth.login.succeeded',
      expect.any(Buffer),
      expect.objectContaining({ persistent: true, messageId: 'e1' }),
      expect.any(Function),
    );
  });

  it('does not throw on init if the broker is unreachable', async () => {
    (amqp.connect as jest.Mock).mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const sut = new RabbitMqEventPublisher(config);
    await expect(sut.onModuleInit()).resolves.toBeUndefined();
  });

  it('rejects the publish promise when the broker nacks', async () => {
    publish.mockImplementationOnce((_ex, _rk, _c, _o, cb) =>
      cb(new Error('nack')),
    );
    const sut = new RabbitMqEventPublisher(config);
    await sut.onModuleInit();
    await expect(sut.publish('auth.login.failed', event)).rejects.toThrow(
      'nack',
    );
  });

  it('closes channel and connection on destroy', async () => {
    const sut = new RabbitMqEventPublisher(config);
    await sut.onModuleInit();
    await sut.onModuleDestroy();
    expect(channel.close).toHaveBeenCalled();
    expect(connection.close).toHaveBeenCalled();
  });
});
