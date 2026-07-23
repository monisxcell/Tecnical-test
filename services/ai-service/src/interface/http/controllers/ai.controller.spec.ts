import { UnauthorizedException } from '@nestjs/common';
import { GenerateUserReportUseCase } from '../../../application/use-cases/generate-user-report.use-case';
import { GetMetricsUseCase } from '../../../application/use-cases/get-metrics.use-case';
import { IngestDocumentsUseCase } from '../../../application/use-cases/ingest-documents.use-case';
import { QueryAgentUseCase } from '../../../application/use-cases/query-agent.use-case';
import { AuthenticatedRequest } from '../guards/jwt-auth.guard';
import { AiController } from './ai.controller';

function reqWith(headers: Record<string, string>): AuthenticatedRequest {
  return { headers } as unknown as AuthenticatedRequest;
}

describe('AiController', () => {
  const queryAgent = { execute: jest.fn().mockResolvedValue({ answer: 'a' }) };
  const ingest = { execute: jest.fn().mockResolvedValue({ chunks: 3 }) };
  const report = { execute: jest.fn().mockResolvedValue({ answer: 'r' }) };
  const metrics = { execute: jest.fn().mockReturnValue({ totalRequests: 1 }) };

  const controller = new AiController(
    queryAgent as unknown as QueryAgentUseCase,
    ingest as unknown as IngestDocumentsUseCase,
    report as unknown as GenerateUserReportUseCase,
    metrics as unknown as GetMetricsUseCase,
  );

  afterEach(() => jest.clearAllMocks());

  it('delegates a query, propagating the trace id', async () => {
    const out = await controller.query(
      { query: 'hi', topK: 2 },
      reqWith({ 'x-request-id': 't1' }),
    );
    expect(out).toEqual({ answer: 'a' });
    expect(queryAgent.execute).toHaveBeenCalledWith({
      query: 'hi',
      topK: 2,
      traceId: 't1',
    });
  });

  it('delegates ingestion', async () => {
    const docs = [{ text: 'x' }];
    await controller.ingest({ documents: docs });
    expect(ingest.execute).toHaveBeenCalledWith(docs);
  });

  it('propagates the bearer token to the report use case', async () => {
    await controller.report(
      { request: 'summary' },
      reqWith({ authorization: 'Bearer tok', 'x-request-id': 't2' }),
    );
    expect(report.execute).toHaveBeenCalledWith({
      request: 'summary',
      caller: { bearerToken: 'tok', traceId: 't2' },
    });
  });

  it('rejects a report without a bearer token', async () => {
    await expect(controller.report({}, reqWith({}))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('returns the metrics snapshot', () => {
    expect(controller.metrics()).toEqual({ totalRequests: 1 });
  });
});
