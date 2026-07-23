import { UpstreamServiceError } from '../../domain/errors/domain-error';
import { FetchLike } from '../vector-store/qdrant-vector-store';
import { UserServiceClient } from './user-service-client';

const config = {
  baseUrl: 'http://user-service:3000',
  timeoutMs: 1000,
  pageSize: 2,
  maxPages: 3,
};

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

describe('UserServiceClient', () => {
  it('propagates the bearer token and trace id', async () => {
    const fetchFn = jest.fn().mockResolvedValue(
      jsonResponse(200, { items: [{ id: '1', email: 'a@x.io', name: 'Ann', active: true }] }),
    ) as jest.MockedFunction<FetchLike>;
    const client = new UserServiceClient(config, fetchFn);

    const users = await client.listUsers({ bearerToken: 'tok', traceId: 't1' });

    expect(users).toHaveLength(1);
    const headers = fetchFn.mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer tok');
    expect(headers['x-request-id']).toBe('t1');
  });

  it('walks pages until a short page is returned', async () => {
    const full = {
      items: [
        { id: '1', email: 'a@x.io', name: 'Ann', active: true },
        { id: '2', email: 'b@x.io', name: 'Bob', active: false },
      ],
    };
    const short = { items: [{ id: '3', email: 'c@x.io', name: 'Cid', active: true }] };
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, full))
      .mockResolvedValueOnce(jsonResponse(200, short)) as jest.MockedFunction<FetchLike>;
    const client = new UserServiceClient(config, fetchFn);
    const users = await client.listUsers({ bearerToken: 'tok', traceId: null });
    expect(users).toHaveLength(3);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('accepts a bare array response', async () => {
    const fetchFn = jest.fn().mockResolvedValue(
      jsonResponse(200, [{ id: '1', email: 'a@x.io', name: 'Ann' }]),
    ) as jest.MockedFunction<FetchLike>;
    const client = new UserServiceClient(config, fetchFn);
    const users = await client.listUsers({ bearerToken: 'tok', traceId: null });
    expect(users[0].active).toBe(true); // defaults to active when absent
  });

  it('raises a domain error on a non-2xx response', async () => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse(403, {})) as jest.MockedFunction<FetchLike>;
    const client = new UserServiceClient(config, fetchFn);
    await expect(
      client.listUsers({ bearerToken: 'tok', traceId: null }),
    ).rejects.toThrow(UpstreamServiceError);
  });

  it('wraps network errors as a domain error', async () => {
    const fetchFn = jest.fn().mockRejectedValue(new Error('timeout')) as jest.MockedFunction<FetchLike>;
    const client = new UserServiceClient(config, fetchFn);
    await expect(
      client.listUsers({ bearerToken: 'tok', traceId: null }),
    ).rejects.toThrow(UpstreamServiceError);
  });
});
