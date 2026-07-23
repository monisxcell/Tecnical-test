import { VectorStoreUnavailableError } from '../../domain/errors/domain-error';
import { FetchLike, QdrantVectorStore } from './qdrant-vector-store';

const config = {
  url: 'http://qdrant:6333',
  collection: 'kb',
  timeoutMs: 1000,
};

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

describe('QdrantVectorStore', () => {
  it('does not recreate an existing collection', async () => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse(200, {})) as jest.MockedFunction<FetchLike>;
    const store = new QdrantVectorStore(config, fetchFn);
    await store.ensureCollection(384);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0][0]).toContain('/collections/kb');
    expect(fetchFn.mock.calls[0][1]?.method).toBe('GET');
  });

  it('validates the dimension of an existing collection and accepts a match', async () => {
    const fetchFn = jest.fn().mockResolvedValue(
      jsonResponse(200, {
        result: { config: { params: { vectors: { size: 384, distance: 'Cosine' } } } },
      }),
    ) as jest.MockedFunction<FetchLike>;
    const store = new QdrantVectorStore(config, fetchFn);
    await expect(store.ensureCollection(384)).resolves.toBeUndefined();
    expect(fetchFn).toHaveBeenCalledTimes(1); // no PUT recreate
  });

  it('throws an explicit error when the existing dimension differs', async () => {
    const fetchFn = jest.fn().mockResolvedValue(
      jsonResponse(200, {
        result: { config: { params: { vectors: { size: 512 } } } },
      }),
    ) as jest.MockedFunction<FetchLike>;
    const store = new QdrantVectorStore(config, fetchFn);
    await expect(store.ensureCollection(384)).rejects.toThrow(/dimension 512/);
  });

  it('creates the collection with the given dimension when missing', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(404, {}))
      .mockResolvedValueOnce(jsonResponse(200, {})) as jest.MockedFunction<FetchLike>;
    const store = new QdrantVectorStore(config, fetchFn);
    await store.ensureCollection(384);
    const putCall = fetchFn.mock.calls[1];
    expect(putCall[1]?.method).toBe('PUT');
    expect(putCall[1]?.body).toContain('"size":384');
    expect(putCall[1]?.body).toContain('Cosine');
  });

  it('upserts points and sends the api key header when configured', async () => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse(200, {})) as jest.MockedFunction<FetchLike>;
    const store = new QdrantVectorStore({ ...config, apiKey: 'secret' }, fetchFn);
    await store.upsert([
      { id: 'a', vector: [0.1], payload: { text: 't', source: 's', position: 0 } },
    ]);
    expect(fetchFn.mock.calls[0][1]?.headers?.['api-key']).toBe('secret');
    expect(fetchFn.mock.calls[0][0]).toContain('points?wait=true');
  });

  it('skips the network call when upserting an empty batch', async () => {
    const fetchFn = jest.fn() as jest.MockedFunction<FetchLike>;
    const store = new QdrantVectorStore(config, fetchFn);
    await store.upsert([]);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('maps search hits to vector matches', async () => {
    const fetchFn = jest.fn().mockResolvedValue(
      jsonResponse(200, {
        result: [
          { id: 'a', score: 0.9, payload: { text: 'hello', source: 'kb' } },
          { id: 5, score: 0.5, payload: {} },
        ],
      }),
    ) as jest.MockedFunction<FetchLike>;
    const store = new QdrantVectorStore(config, fetchFn);
    const matches = await store.search([0.1, 0.2], 5);
    expect(matches).toHaveLength(2);
    expect(matches[0]).toMatchObject({ id: 'a', score: 0.9 });
    expect(matches[0].payload.text).toBe('hello');
    expect(matches[1].id).toBe('5');
    expect(matches[1].payload.source).toBe('unknown');
  });

  it('raises a domain error on an unexpected status', async () => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse(500, { error: 'boom' })) as jest.MockedFunction<FetchLike>;
    const store = new QdrantVectorStore(config, fetchFn);
    await expect(store.search([0.1], 3)).rejects.toThrow(VectorStoreUnavailableError);
  });

  it('logs the internal detail but does not leak it to the client (B2)', async () => {
    const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
    const fetchFn = jest.fn().mockResolvedValue(
      jsonResponse(500, { error: 'secret-internal-detail' }),
    ) as jest.MockedFunction<FetchLike>;
    const store = new QdrantVectorStore(config, fetchFn, logger);

    let caught: Error | undefined;
    await store.search([0.1], 3).catch((e) => (caught = e as Error));

    expect(caught).toBeInstanceOf(VectorStoreUnavailableError);
    // The client-facing message must be generic.
    expect(caught?.message).not.toContain('secret-internal-detail');
    // The detail is captured in the server log instead.
    expect(logger.error).toHaveBeenCalledWith(
      'qdrant request failed',
      expect.objectContaining({ status: 500, detail: expect.stringContaining('secret-internal-detail') }),
    );
  });

  it('wraps network failures as a domain error', async () => {
    const fetchFn = jest.fn().mockRejectedValue(new Error('ECONNREFUSED')) as jest.MockedFunction<FetchLike>;
    const store = new QdrantVectorStore(config, fetchFn);
    await expect(store.search([0.1], 3)).rejects.toThrow(VectorStoreUnavailableError);
  });
});
