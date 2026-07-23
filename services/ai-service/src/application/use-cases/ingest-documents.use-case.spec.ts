import { InvalidDocumentError } from '../../domain/errors/domain-error';
import { EmbeddingModel } from '../ports/embedding-model.port';
import { LoggerPort } from '../ports/logger.port';
import { IdGenerator } from '../ports/support.port';
import { VectorPoint, VectorStore } from '../ports/vector-store.port';
import { IngestConfig, IngestDocumentsUseCase } from './ingest-documents.use-case';

const config: IngestConfig = {
  collection: 'kb',
  chunkSize: 40,
  chunkOverlap: 5,
  maxDocuments: 3,
  maxChunksPerRequest: 500,
};

function makeDeps() {
  let counter = 0;
  const upserted: VectorPoint[] = [];
  const embeddings: EmbeddingModel = {
    embed: jest
      .fn()
      .mockImplementation((texts: string[]) =>
        Promise.resolve(texts.map(() => [0.1, 0.2, 0.3])),
      ),
    dimension: () => 3,
    name: () => 'fake-embed',
  };
  const vectors: VectorStore = {
    ensureCollection: jest.fn(),
    upsert: jest.fn().mockImplementation((p: VectorPoint[]) => {
      upserted.push(...p);
      return Promise.resolve();
    }),
    search: jest.fn(),
  };
  const ids: IdGenerator = { uuid: () => `id-${counter++}` };
  const logger: LoggerPort = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return { embeddings, vectors, ids, logger, upserted };
}

describe('IngestDocumentsUseCase', () => {
  it('chunks, embeds and upserts documents, ensuring the collection', async () => {
    const d = makeDeps();
    const uc = new IngestDocumentsUseCase(
      d.embeddings, d.vectors, d.ids, d.logger, config,
    );
    const longText = Array.from({ length: 30 }, (_, i) => `word${i}`).join(' ');

    const result = await uc.execute([{ text: longText, source: 'guide.md' }]);

    expect(d.vectors.ensureCollection).toHaveBeenCalledWith(3);
    expect(result.chunks).toBeGreaterThan(1);
    expect(result.documents).toBe(1);
    expect(result.dimension).toBe(3);
    expect(d.upserted.length).toBe(result.chunks);
    expect(d.upserted[0].payload.source).toBe('guide.md');
    expect(d.upserted[0].vector).toEqual([0.1, 0.2, 0.3]);
  });

  it('rejects an empty document list', async () => {
    const d = makeDeps();
    const uc = new IngestDocumentsUseCase(
      d.embeddings, d.vectors, d.ids, d.logger, config,
    );
    await expect(uc.execute([])).rejects.toThrow(InvalidDocumentError);
  });

  it('rejects more documents than allowed', async () => {
    const d = makeDeps();
    const uc = new IngestDocumentsUseCase(
      d.embeddings, d.vectors, d.ids, d.logger, config,
    );
    const docs = Array.from({ length: 4 }, () => ({ text: 'x' }));
    await expect(uc.execute(docs)).rejects.toThrow(/too many documents/);
  });

  it('rejects a document with no textual content', async () => {
    const d = makeDeps();
    const uc = new IngestDocumentsUseCase(
      d.embeddings, d.vectors, d.ids, d.logger, config,
    );
    await expect(uc.execute([{ text: '   ' }])).rejects.toThrow(InvalidDocumentError);
  });

  it('rejects a request that produces more chunks than the aggregate cap', async () => {
    const d = makeDeps();
    const capped = new IngestDocumentsUseCase(d.embeddings, d.vectors, d.ids, d.logger, {
      ...config,
      maxChunksPerRequest: 2,
    });
    const longText = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ');
    await expect(capped.execute([{ text: longText }])).rejects.toThrow(
      /too many chunks/,
    );
    // The embedding pipeline must not be invoked once the cap is exceeded.
    expect(d.embeddings.embed).not.toHaveBeenCalled();
  });

  it('fails if the embedding count does not match the chunk count', async () => {
    const d = makeDeps();
    (d.embeddings.embed as jest.Mock).mockResolvedValueOnce([]); // mismatch
    const uc = new IngestDocumentsUseCase(
      d.embeddings, d.vectors, d.ids, d.logger, config,
    );
    await expect(uc.execute([{ text: 'hello world' }])).rejects.toThrow(
      /embedding count/,
    );
  });
});
