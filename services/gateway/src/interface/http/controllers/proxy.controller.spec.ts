import { RouteNotFoundError } from '../../../domain/errors/gateway-error';
import { AppConfig } from '../../../infrastructure/config/configuration';
import { ProxyController } from './proxy.controller';

const config = {
  services: {
    auth: 'http://auth:3000',
    user: 'http://user:3000',
    role: 'http://role:3000',
    audit: 'http://audit:3000',
    ai: 'http://ai:3000',
  },
  http: { timeoutMs: 5000, retries: 2, retryBackoffMs: 100 },
} as AppConfig;

function makeResponse() {
  const res: Record<string, jest.Mock> = {};
  res.status = jest.fn().mockReturnValue(res);
  res.setHeader = jest.fn().mockReturnValue(res);
  res.send = jest.fn().mockReturnValue(res);
  return res as never;
}

describe('ProxyController', () => {
  it('resolves the route, forwards headers/body and relays the response', async () => {
    const proxy = {
      execute: jest.fn().mockResolvedValue({
        status: 201,
        headers: { 'content-type': 'application/json' },
        body: Buffer.from('{"id":"1"}'),
      }),
    } as never;
    const controller = new ProxyController(config, proxy);

    const req = {
      method: 'POST',
      path: '/api/users',
      originalUrl: '/api/users?x=1',
      id: 'trace-1', // edge-assigned correlation id (from the pino logger)
      headers: { authorization: 'Bearer t' },
      rawBody: Buffer.from('{"email":"a@b.c"}'),
      ip: '1.2.3.4',
      socket: {},
    } as never;
    const res = makeResponse();

    await controller.handle(req, res);

    const call = (proxy as { execute: jest.Mock }).execute.mock.calls[0][0];
    expect(call.service).toBe('user');
    expect(call.method).toBe('POST');
    expect(call.url).toBe('http://user:3000/api/users?x=1');
    expect(call.headers.authorization).toBe('Bearer t');
    expect(call.headers['x-request-id']).toBe('trace-1');
    expect(call.body.toString()).toBe('{"email":"a@b.c"}');

    expect((res as unknown as { status: jest.Mock }).status).toHaveBeenCalledWith(201);
    expect((res as unknown as { send: jest.Mock }).send).toHaveBeenCalledWith(
      Buffer.from('{"id":"1"}'),
    );
  });

  it('relays Set-Cookie (list) and etag headers transparently', async () => {
    const proxy = {
      execute: jest.fn().mockResolvedValue({
        status: 200,
        headers: { 'content-type': 'application/json', etag: 'W/"abc"' },
        setCookies: ['rt=xyz; HttpOnly', 'sid=1; HttpOnly'],
        body: Buffer.from('{}'),
      }),
    } as never;
    const controller = new ProxyController(config, proxy);

    const req = {
      method: 'POST',
      path: '/api/auth/login',
      originalUrl: '/api/auth/login',
      headers: {},
      rawBody: Buffer.from('{"email":"a@b.c"}'),
      socket: {},
    } as never;
    const res = makeResponse();

    await controller.handle(req, res);

    const setHeader = (res as unknown as { setHeader: jest.Mock }).setHeader;
    expect(setHeader).toHaveBeenCalledWith('set-cookie', [
      'rt=xyz; HttpOnly',
      'sid=1; HttpOnly',
    ]);
    expect(setHeader).toHaveBeenCalledWith('etag', 'W/"abc"');
  });

  it('does not forward a body for GET', async () => {
    const proxy = {
      execute: jest
        .fn()
        .mockResolvedValue({ status: 200, headers: {}, body: Buffer.from('') }),
    } as never;
    const controller = new ProxyController(config, proxy);

    const req = {
      method: 'GET',
      path: '/api/users/1',
      originalUrl: '/api/users/1',
      headers: {},
      rawBody: Buffer.from('ignored'),
      socket: {},
    } as never;

    await controller.handle(req, makeResponse());

    const call = (proxy as { execute: jest.Mock }).execute.mock.calls[0][0];
    expect(call.body).toBeUndefined();
    expect(call.service).toBe('user');
  });

  it('throws RouteNotFound for an unmapped path', async () => {
    const proxy = { execute: jest.fn() } as never;
    const controller = new ProxyController(config, proxy);
    const req = {
      method: 'GET',
      path: '/api/unknown',
      originalUrl: '/api/unknown',
      headers: {},
      socket: {},
    } as never;

    await expect(controller.handle(req, makeResponse())).rejects.toBeInstanceOf(
      RouteNotFoundError,
    );
    expect((proxy as { execute: jest.Mock }).execute).not.toHaveBeenCalled();
  });
});
