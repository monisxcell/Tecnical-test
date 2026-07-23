import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { IngestRequestDto } from './ingest-request.dto';
import { QueryRequestDto } from './query-request.dto';
import { ReportRequestDto } from './report-request.dto';

function errorsFor<T extends object>(cls: new () => T, payload: unknown) {
  const instance = plainToInstance(cls, payload);
  return validateSync(instance as object, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
}

describe('QueryRequestDto', () => {
  it('accepts a valid query', () => {
    expect(errorsFor(QueryRequestDto, { query: 'hello' })).toHaveLength(0);
  });

  it('rejects an empty query', () => {
    expect(errorsFor(QueryRequestDto, { query: '' }).length).toBeGreaterThan(0);
  });

  it('rejects an out-of-range topK', () => {
    expect(
      errorsFor(QueryRequestDto, { query: 'hi', topK: 99 }).length,
    ).toBeGreaterThan(0);
  });
});

describe('IngestRequestDto', () => {
  it('accepts documents with text', () => {
    expect(
      errorsFor(IngestRequestDto, { documents: [{ text: 'content' }] }),
    ).toHaveLength(0);
  });

  it('rejects an empty documents array', () => {
    expect(
      errorsFor(IngestRequestDto, { documents: [] }).length,
    ).toBeGreaterThan(0);
  });

  it('rejects a document with empty text', () => {
    expect(
      errorsFor(IngestRequestDto, { documents: [{ text: '' }] }).length,
    ).toBeGreaterThan(0);
  });

  it('rejects more than 20 documents (A2 anti-DoS)', () => {
    const documents = Array.from({ length: 21 }, () => ({ text: 'x' }));
    expect(errorsFor(IngestRequestDto, { documents }).length).toBeGreaterThan(0);
  });

  it('rejects a document whose text exceeds 20000 characters (A2 anti-DoS)', () => {
    expect(
      errorsFor(IngestRequestDto, {
        documents: [{ text: 'x'.repeat(20001) }],
      }).length,
    ).toBeGreaterThan(0);
  });
});

describe('ReportRequestDto', () => {
  it('accepts an empty body (request optional)', () => {
    expect(errorsFor(ReportRequestDto, {})).toHaveLength(0);
  });

  it('rejects an overly long request', () => {
    expect(
      errorsFor(ReportRequestDto, { request: 'x'.repeat(1001) }).length,
    ).toBeGreaterThan(0);
  });
});
