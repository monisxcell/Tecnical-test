import { HttpException, HttpStatus } from '@nestjs/common';
import {
  RouteNotFoundError,
  UpstreamTimeoutError,
} from '../../../domain/errors/gateway-error';
import { GatewayExceptionFilter } from './gateway-exception.filter';

function host(
  url = '/api/users',
  headers: Record<string, string> = {},
  id?: string,
) {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const response = { status };
  const request = { method: 'GET', url, headers, id };
  return {
    json,
    status,
    argsHost: {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => request,
      }),
    } as never,
  };
}

describe('GatewayExceptionFilter', () => {
  const filter = new GatewayExceptionFilter();

  it('maps a gateway error to its status and code', () => {
    const { status, json, argsHost } = host();
    filter.catch(new RouteNotFoundError('/api/nope'), argsHost);
    expect(status).toHaveBeenCalledWith(404);
    expect(json.mock.calls[0][0]).toMatchObject({
      statusCode: 404,
      code: 'ROUTE_NOT_FOUND',
    });
  });

  it('maps an upstream timeout to 504', () => {
    const { status, argsHost } = host();
    filter.catch(new UpstreamTimeoutError('ai'), argsHost);
    expect(status).toHaveBeenCalledWith(504);
  });

  it('maps an HttpException (e.g. 429 throttling)', () => {
    const { status, json, argsHost } = host();
    filter.catch(
      new HttpException('Too Many Requests', HttpStatus.TOO_MANY_REQUESTS),
      argsHost,
    );
    expect(status).toHaveBeenCalledWith(429);
    expect(json.mock.calls[0][0].code).toBe('RATE_LIMITED');
  });

  it('includes the edge-assigned correlation id', () => {
    const { json, argsHost } = host('/api/users', {}, 'trace-9');
    filter.catch(new RouteNotFoundError('/x'), argsHost);
    expect(json.mock.calls[0][0].traceId).toBe('trace-9');
  });

  it('falls back to 500 for unknown errors', () => {
    const { status, json, argsHost } = host();
    filter.catch(new Error('kaboom'), argsHost);
    expect(status).toHaveBeenCalledWith(500);
    expect(json.mock.calls[0][0].code).toBe('INTERNAL_ERROR');
  });
});
