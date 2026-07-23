import {
  ProvisionAction,
  ProvisionDecision,
} from '../../application/use-cases/provision-user.use-case';
import { AppConfig } from '../config/configuration';
import {
  ConsumedMessage,
  CREDENTIAL_REGISTERED_KEY,
  DOMAIN_EVENTS_EXCHANGE,
  PROVISIONING_DLQ,
  PROVISIONING_DLX,
  PROVISIONING_QUEUE,
  RabbitMqProvisioningConsumer,
} from './rabbitmq-provisioning-consumer';

class FakeChannel {
  public acked: ConsumedMessage[] = [];
  public nacked: Array<{ requeue: boolean }> = [];
  ack(msg: ConsumedMessage): void {
    this.acked.push(msg);
  }
  nack(_msg: ConsumedMessage, _allUpTo: boolean, requeue: boolean): void {
    this.nacked.push({ requeue });
  }
}

const config = {
  rabbitmqUrl: 'amqp://x',
  consumer: { prefetch: 10 },
} as AppConfig;

function message(body: unknown): ConsumedMessage {
  return {
    content: Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)),
  };
}

function build(decision: ProvisionDecision | Error) {
  const provision = {
    handle: jest.fn(async () => {
      if (decision instanceof Error) throw decision;
      return decision;
    }),
  };
  const consumer = new RabbitMqProvisioningConsumer(config, provision as never);
  return { consumer, provision };
}

describe('RabbitMqProvisioningConsumer.processMessage', () => {
  it('acks on an Ack decision', async () => {
    const { consumer } = build({ action: ProvisionAction.Ack });
    const channel = new FakeChannel();
    await consumer.processMessage(channel, message({ ok: true }));
    expect(channel.acked).toHaveLength(1);
    expect(channel.nacked).toHaveLength(0);
  });

  it('nacks with requeue=true on a Retry decision', async () => {
    const { consumer } = build({ action: ProvisionAction.Retry });
    const channel = new FakeChannel();
    await consumer.processMessage(channel, message({ ok: true }));
    expect(channel.nacked).toEqual([{ requeue: true }]);
    expect(channel.acked).toHaveLength(0);
  });

  it('nacks to the DLX (requeue=false) on a DeadLetter decision', async () => {
    const { consumer } = build({ action: ProvisionAction.DeadLetter });
    const channel = new FakeChannel();
    await consumer.processMessage(channel, message('{bad'));
    expect(channel.nacked).toEqual([{ requeue: false }]);
  });

  it('forwards the raw message body to the use case', async () => {
    const { consumer, provision } = build({ action: ProvisionAction.Ack });
    const channel = new FakeChannel();
    await consumer.processMessage(channel, message({ hello: 'world' }));
    expect(provision.handle).toHaveBeenCalledWith(
      JSON.stringify({ hello: 'world' }),
    );
  });

  it('nacks to the DLX when the use case throws unexpectedly (never blocks the queue)', async () => {
    const { consumer } = build(new Error('boom'));
    const channel = new FakeChannel();
    await consumer.processMessage(channel, message({ ok: true }));
    expect(channel.nacked).toEqual([{ requeue: false }]);
  });

  it('reports connection state for the health check', () => {
    const { consumer } = build({ action: ProvisionAction.Ack });
    expect(consumer.isConnected()).toBe(false);
  });
});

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

describe('RabbitMqProvisioningConsumer.setupTopology', () => {
  it('declares the durable queue with a DLQ bound to the specific routing key', async () => {
    const { consumer } = build({ action: ProvisionAction.Ack });
    const channel = new FakeTopologyChannel();
    await consumer.setupTopology(channel);

    expect(channel.exchanges).toEqual(
      expect.arrayContaining([
        { name: DOMAIN_EVENTS_EXCHANGE, type: 'topic', options: { durable: true } },
        { name: PROVISIONING_DLX, type: 'fanout', options: { durable: true } },
      ]),
    );

    const main = channel.queues.find((q) => q.name === PROVISIONING_QUEUE);
    expect(main?.options).toMatchObject({
      durable: true,
      deadLetterExchange: PROVISIONING_DLX,
    });

    const dlq = channel.queues.find((q) => q.name === PROVISIONING_DLQ);
    expect(dlq?.options).toMatchObject({ durable: true });

    expect(channel.binds).toEqual(
      expect.arrayContaining([
        { queue: PROVISIONING_DLQ, source: PROVISIONING_DLX, pattern: '' },
        {
          queue: PROVISIONING_QUEUE,
          source: DOMAIN_EVENTS_EXCHANGE,
          pattern: CREDENTIAL_REGISTERED_KEY,
        },
      ]),
    );

    expect(channel.prefetched).toBe(10);
  });
});
