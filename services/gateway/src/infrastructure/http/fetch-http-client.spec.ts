import {
  UpstreamTimeoutError,
  UpstreamUnavailableError,
} from '../../domain/errors/gateway-error';
import { FetchHttpClient, FetchLike } from './fetch-http-client';

function fakeResponse(
  status: number,
  bodyText: string,
  headers: Record<string, string>,
  setCookies: string[] = [],
) {
  return {
    status,
    headers: {
      forEach: (cb: (value: string, key: string) => void) => {
        for (const [k, v] of Object.entries(headers)) cb(v, k);
      },
      getSetCookie: () => setCookies,
    },
    arrayBuffer: async () =>
      Uint8Array.from(Buffer.from(bodyText)).buffer as ArrayBuffer,
  };
}

const request = {
  method: 'GET',
  url: 'http://user:3000/api/users/1',
  headers: {},
  timeoutMs: 1000,
};

describe('FetchHttpClient', () => {
  it('returns status, lowercased headers and a body buffer', async () => {
    const fetchFn: FetchLike = jest
      .fn()
      .mockResolvedValue(
        fakeResponse(200, '{"id":"1"}', { 'Content-Type': 'application/json' }),
      );
    const client = new FetchHttpClient(fetchFn);

    const res = await client.send(request);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/json');
    expect(res.body.toString()).toBe('{"id":"1"}');
  });

  it('captures multiple Set-Cookie values individually', async () => {
    const fetchFn: FetchLike = jest
      .fn()
      .mockResolvedValue(
        fakeResponse(
          200,
          '{}',
          { 'content-type': 'application/json' },
          ['a=1; HttpOnly', 'b=2; HttpOnly'],
        ),
      );
    const client = new FetchHttpClient(fetchFn);

    const res = await client.send(request);
    expect(res.setCookies).toEqual(['a=1; HttpOnly', 'b=2; HttpOnly']);
    // The folded header form must not be relayed alongside the split list.
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('maps an aborted call to a timeout error', async () => {
    const fetchFn: FetchLike = jest.fn().mockImplementation(() => {
      const err = new Error('aborted');
      err.name = 'AbortError';
      return Promise.reject(err);
    });
    const client = new FetchHttpClient(fetchFn);

    await expect(client.send(request)).rejects.toBeInstanceOf(
      UpstreamTimeoutError,
    );
  });

  it('maps a connection failure to an unavailable error', async () => {
    const fetchFn: FetchLike = jest
      .fn()
      .mockRejectedValue(new Error('ECONNREFUSED'));
    const client = new FetchHttpClient(fetchFn);

    await expect(client.send(request)).rejects.toBeInstanceOf(
      UpstreamUnavailableError,
    );
  });

  it('passes method, headers and body through to fetch', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValue(fakeResponse(201, '', {})) as unknown as FetchLike;
    const client = new FetchHttpClient(fetchFn);
    const body = Buffer.from('{"a":1}');

    await client.send({
      method: 'POST',
      url: 'http://user:3000/api/users',
      headers: { authorization: 'Bearer t' },
      body,
      timeoutMs: 500,
    });

    const [, init] = (fetchFn as jest.Mock).mock.calls[0];
    expect(init.method).toBe('POST');
    expect(init.headers.authorization).toBe('Bearer t');
    expect(init.body).toBe(body);
    expect(init.signal).toBeDefined();
  });
});
