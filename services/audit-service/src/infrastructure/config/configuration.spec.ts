import { loadConfig } from './configuration';

describe('loadConfig', () => {
  it('applies safe defaults when env is empty', () => {
    const config = loadConfig({} as NodeJS.ProcessEnv);
    expect(config.port).toBe(3000);
    expect(config.mongoUri).toBe('mongodb://localhost:27017/audit');
    expect(config.rabbitmqUrl).toBe('amqp://guest:guest@localhost:5672');
    expect(config.jwt.algorithm).toBe('HS256');
    expect(config.jwt.issuer).toBe('auth-service');
    expect(config.jwt.audience).toBe('usersystem');
    expect(config.authorization.readerRoles).toEqual(['admin']);
    expect(config.consumer.maxRetries).toBe(5);
    expect(config.consumer.retryBackoffMs).toBe(1000);
    expect(config.consumer.prefetch).toBe(10);
    expect(config.consumer.maxMessageBytes).toBe(65536);
    expect(config.consumer.maxPayloadDepth).toBe(8);
    expect(config.consumer.dlqMaxLength).toBe(10000);
    expect(config.throttle).toEqual({ ttlSeconds: 60, limit: 60 });
  });

  it('parses a custom reader-role set from env (case-normalized)', () => {
    const config = loadConfig({
      AUDIT_READER_ROLES: 'Auditor, Admin , ',
    } as NodeJS.ProcessEnv);
    expect(config.authorization.readerRoles).toEqual(['auditor', 'admin']);
  });

  it('falls back to the default reader role on an empty list', () => {
    const config = loadConfig({
      AUDIT_READER_ROLES: ' , ',
    } as NodeJS.ProcessEnv);
    expect(config.authorization.readerRoles).toEqual(['admin']);
  });

  it('reads consumer, throttle and infra settings from env', () => {
    const config = loadConfig({
      MONGO_URI: 'mongodb://mongo:27017/audit',
      RABBITMQ_URL: 'amqp://x',
      AUDIT_MAX_RETRIES: '2',
      AUDIT_RETRY_BACKOFF_MS: '500',
      AUDIT_PREFETCH: '25',
      AUDIT_MAX_MESSAGE_BYTES: '4096',
      AUDIT_MAX_PAYLOAD_DEPTH: '4',
      AUDIT_DLQ_MAX_LENGTH: '500',
      AUDIT_THROTTLE_TTL: '30',
      AUDIT_THROTTLE_LIMIT: '3',
      JWT_SECRET: 's',
    } as NodeJS.ProcessEnv);
    expect(config.mongoUri).toBe('mongodb://mongo:27017/audit');
    expect(config.rabbitmqUrl).toBe('amqp://x');
    expect(config.consumer).toEqual({
      maxRetries: 2,
      retryBackoffMs: 500,
      prefetch: 25,
      maxMessageBytes: 4096,
      maxPayloadDepth: 4,
      dlqMaxLength: 500,
    });
    expect(config.throttle).toEqual({ ttlSeconds: 30, limit: 3 });
    expect(config.jwt.secret).toBe('s');
  });

  it('falls back to defaults on invalid numeric values', () => {
    const config = loadConfig({
      PORT: 'abc',
      AUDIT_MAX_RETRIES: '-5',
    } as NodeJS.ProcessEnv);
    expect(config.port).toBe(3000);
    expect(config.consumer.maxRetries).toBe(5);
  });
});
