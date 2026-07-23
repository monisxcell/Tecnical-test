import { ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import {
  InvalidQueryError,
  InvalidTokenError,
  LlmRateLimitedError,
  LlmUnavailableError,
  UpstreamServiceError,
} from '../../../domain/errors/domain-error';
import { DomainExceptionFilter } from './domain-exception.filter';

function hostWith(): {
  host: ArgumentsHost;
  status: jest.Mock;
  json: jest.Mock;
} {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ method: 'POST', url: '/api/ai/query', headers: {} }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('DomainExceptionFilter', () => {
  const filter = new DomainExceptionFilter();

  it('maps an invalid token to 401', () => {
    const { host, status, json } = hostWith();
    filter.catch(new InvalidTokenError(), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.UNAUTHORIZED);
    expect(json.mock.calls[0][0].code).toBe('INVALID_TOKEN');
  });

  it('maps an invalid query to 400', () => {
    const { host, status } = hostWith();
    filter.catch(new InvalidQueryError('empty'), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
  });

  it('maps an LLM rate limit to 429', () => {
    const { host, status } = hostWith();
    filter.catch(new LlmRateLimitedError(), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.TOO_MANY_REQUESTS);
  });

  it('maps LLM/vector/upstream unavailability to 503', () => {
    for (const err of [
      new LlmUnavailableError(),
      new UpstreamServiceError('user-service', 'down'),
    ]) {
      const { host, status } = hostWith();
      filter.catch(err, host);
      expect(status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    }
  });

  it('passes through HttpException status', () => {
    const { host, status } = hostWith();
    filter.catch(new HttpException('nope', HttpStatus.FORBIDDEN), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.FORBIDDEN);
  });

  it('maps an unknown error to 500 without leaking details', () => {
    const { host, status, json } = hostWith();
    filter.catch(new Error('secret internal detail'), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json.mock.calls[0][0].message).toBe('Internal server error');
  });
});
