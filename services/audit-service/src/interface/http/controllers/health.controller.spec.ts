import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('checks MongoDB and the RabbitMQ consumer', async () => {
    const health = { check: jest.fn().mockResolvedValue({ status: 'ok' }) };
    const mongo = { pingCheck: jest.fn().mockResolvedValue({ mongodb: { status: 'up' } }) };
    const rabbitmq = { isHealthy: jest.fn().mockReturnValue({ rabbitmq: { status: 'up' } }) };
    const controller = new HealthController(
      health as never,
      mongo as never,
      rabbitmq as never,
    );

    const result = await controller.check();
    expect(result).toEqual({ status: 'ok' });

    const [mongoFn, mqFn] = health.check.mock.calls[0][0];
    await mongoFn();
    mqFn();
    expect(mongo.pingCheck).toHaveBeenCalledWith('mongodb');
    expect(rabbitmq.isHealthy).toHaveBeenCalledWith('rabbitmq');
  });
});
