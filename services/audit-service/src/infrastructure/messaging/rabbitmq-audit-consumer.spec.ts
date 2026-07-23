import {
  ConsumeAction,
  ConsumeDecision,
} from '../../application/use-cases/consume-message.use-case';
import { AppConfig } from '../config/configuration';
import {
  AUDIT_DLQ,
  AUDIT_DLX,
  AUDIT_QUEUE,
  AUDIT_RETRY_QUEUE,
  ConsumedMessage,
  DOMAIN_EVENTS_EXCHANGE,
  RabbitMqAuditConsumer,
  RETRY_COUNT_HEADER,
} from './rabbitmq-audit-consumer';

/** Confirm-channel fake: the publish callback resolves (or rejects) synchronously. */
class FakeChannel {
  public acked: ConsumedMessage[] = [];
  public nacked: Array<{ requeue: boolean }> = [];
  public sent: Array<{ queue: string; content: Buffer; options: any }> = [];
  constructor(private readonly confirmError: Error | null = null) {}
  ack(msg: ConsumedMessage): void {
    this.acked.push(msg);
  }
  nack(_msg: ConsumedMessage, _allUpTo: boolean, requeue: boolean): void {
    this.nacked.push({ requeue });
  }
  sendToQueue(
    queue: string,
    content: Buffer,
    options: any,
    callback: (err: Error | null) => void,
  ): boolean {
    this.sent.push({ queue, content, options });
    callback(this.confirmError);
    return this.confirmError === null;
  }
}

function message(
  body: unknown,
  headers: Record<string, unknown> = {},
): ConsumedMessage {
  return {
    content: Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)),
    properties: { headers },
  };
}

const config = {
  rabbitmqUrl: 'amqp://x',
  consumer: {
    maxRetries: 3,
    retryBackoffMs: 1000,
    prefetch: 10,
    maxMessageBytes: 65536,
    maxPayloadDepth: 8,
    dlqMaxLength: 10000,
  },
} as AppConfig;

function build(decision: ConsumeDecision | Error) {
  const consume = {
    handle: jest.fn(async () => {
      if (decision instanceof Error) throw decision;
      return decision;
    }),
  };
  const consumer = new RabbitMqAuditConsumer(config, consume as never);
  return { consumer, consume };
}

describe('RabbitMqAuditConsumer.processMessage', () => {
  it('acks on an Ack decision', async () => {
    const { consumer } = build({ action: ConsumeAction.Ack });
    const channel = new FakeChannel();
    const msg = message({ ok: true });
    await consumer.processMessage(channel, msg);
    expect(channel.acked).toHaveLength(1);
    expect(channel.nacked).toHaveLength(0);
  });

  it('nacks to the DLX (requeue=false) on a DeadLetter decision', async () => {
    const { consumer } = build({ action: ConsumeAction.DeadLetter, reason: 'poison' });
    const channel = new FakeChannel();
    await consumer.processMessage(channel, message('{bad'));
    expect(channel.nacked).toEqual([{ requeue: false }]);
    expect(channel.acked).toHaveLength(0);
  });

  it('republishes to the retry queue with backoff + incremented counter, then acks after confirm', async () => {
    const { consumer } = build({ action: ConsumeAction.Retry, retryCount: 1 });
    const channel = new FakeChannel();
    await consumer.processMessage(channel, message({ ok: true }, {}));
    expect(channel.sent).toHaveLength(1);
    const sent = channel.sent[0];
    expect(sent.queue).toBe(AUDIT_RETRY_QUEUE);
    expect(sent.options.expiration).toBe('1000'); // base * 2^0
    expect(sent.options.headers[RETRY_COUNT_HEADER]).toBe(1);
    expect(sent.options.persistent).toBe(true);
    // Original delivery is acked only after the broker confirms the retry copy.
    expect(channel.acked).toHaveLength(1);
    expect(channel.nacked).toHaveLength(0);
  });

  it('requeues the original (requeue=true) when the retry publish is NOT confirmed', async () => {
    const { consumer } = build({ action: ConsumeAction.Retry, retryCount: 1 });
    const channel = new FakeChannel(new Error('broker nack'));
    await consumer.processMessage(channel, message({ ok: true }));
    // No ack (would risk losing the event); the original is requeued instead.
    expect(channel.acked).toHaveLength(0);
    expect(channel.nacked).toEqual([{ requeue: true }]);
  });

  it('applies exponential backoff based on the next attempt number', async () => {
    const { consumer } = build({ action: ConsumeAction.Retry, retryCount: 3 });
    const channel = new FakeChannel();
    await consumer.processMessage(channel, message({ ok: true }, { [RETRY_COUNT_HEADER]: 2 }));
    // attempt 3 -> base * 2^(3-1) = 1000 * 4
    expect(channel.sent[0].options.expiration).toBe('4000');
  });

  it('passes the current retry count from the header into the decision', async () => {
    const { consumer, consume } = build({ action: ConsumeAction.Ack });
    const channel = new FakeChannel();
    await consumer.processMessage(channel, message({ ok: true }, { [RETRY_COUNT_HEADER]: 2 }));
    expect(consume.handle).toHaveBeenCalledWith(expect.any(String), 2);
  });

  it('defaults the retry count to 0 when the header is absent or invalid', async () => {
    const { consumer, consume } = build({ action: ConsumeAction.Ack });
    const channel = new FakeChannel();
    await consumer.processMessage(channel, message({ ok: true }, { [RETRY_COUNT_HEADER]: 'nope' }));
    expect(consume.handle).toHaveBeenCalledWith(expect.any(String), 0);
  });

  it('clamps a forged over-budget retry header to maxRetries', async () => {
    const { consumer, consume } = build({ action: ConsumeAction.Ack });
    const channel = new FakeChannel();
    await consumer.processMessage(
      channel,
      message({ ok: true }, { [RETRY_COUNT_HEADER]: 999 }),
    );
    // maxRetries = 3 -> a forged 999 cannot inflate the budget.
    expect(consume.handle).toHaveBeenCalledWith(expect.any(String), 3);
  });

  it('nacks to the DLX when the handler throws unexpectedly (never blocks the queue)', async () => {
    const { consumer } = build(new Error('boom'));
    const channel = new FakeChannel();
    await consumer.processMessage(channel, message({ ok: true }));
    expect(channel.nacked).toEqual([{ requeue: false }]);
  });

  it('reports connection state for the health check', () => {
    const { consumer } = build({ action: ConsumeAction.Ack });
    expect(consumer.isConnected()).toBe(false);
  });
});

/** Fake channel capturing topology declarations. */
class FakeTopologyChannel {
  public exchanges: Array<{ name: string; type: string; options: any }> = [];
  public queues: Array<{ name: string; options: any }> = [];
  public binds: Array<{ queue: string; source: string; pattern: string }> = [];
  public prefetched?: number;
  async assertExchange(name: string, type: string, options: any) {
    this.exchanges.push({ name, type, options });
    return {};
  }
  async assertQueue(name: string, options: any) {
    this.queues.push({ name, options });
    return {};
  }
  async bindQueue(queue: string, source: string, pattern: string) {
    this.binds.push({ queue, source, pattern });
    return {};
  }
  async prefetch(count: number) {
    this.prefetched = count;
    return {};
  }
}

describe('RabbitMqAuditConsumer.setupTopology', () => {
  it('declares exchanges, queues, bindings and QoS as expected', async () => {
    const { consumer } = build({ action: ConsumeAction.Ack });
    const channel = new FakeTopologyChannel();
    await consumer.setupTopology(channel);

    // topic exchange for domain events + fanout DLX
    expect(channel.exchanges).toEqual(
      expect.arrayContaining([
        { name: DOMAIN_EVENTS_EXCHANGE, type: 'topic', options: { durable: true } },
        { name: AUDIT_DLX, type: 'fanout', options: { durable: true } },
      ]),
    );

    // DLQ: durable + bounded length
    const dlq = channel.queues.find((q) => q.name === AUDIT_DLQ);
    expect(dlq?.options).toMatchObject({ durable: true, maxLength: 10000 });

    // main queue: durable + dead-letters to the DLX
    const main = channel.queues.find((q) => q.name === AUDIT_QUEUE);
    expect(main?.options).toMatchObject({
      durable: true,
      deadLetterExchange: AUDIT_DLX,
    });

    // retry queue: TTL-expiry routes back to the main queue via default exchange
    const retry = channel.queues.find((q) => q.name === AUDIT_RETRY_QUEUE);
    expect(retry?.options).toMatchObject({
      durable: true,
      deadLetterExchange: '',
      deadLetterRoutingKey: AUDIT_QUEUE,
    });

    // bindings: DLQ to DLX (''), main queue to domain.events with '#'
    expect(channel.binds).toEqual(
      expect.arrayContaining([
        { queue: AUDIT_DLQ, source: AUDIT_DLX, pattern: '' },
        { queue: AUDIT_QUEUE, source: DOMAIN_EVENTS_EXCHANGE, pattern: '#' },
      ]),
    );

    // prefetch (competing consumers)
    expect(channel.prefetched).toBe(10);
  });
});
