import {
  ForbiddenException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditRecordNotFoundError,
  InvalidTokenError,
  MalformedEventError,
} from '../../../domain/errors/domain-error';
import { DomainExceptionFilter } from './domain-exception.filter';

function host(url = '/api/audit') {
  const json = jest.fn();
  const status = jest.fn(() => ({ json }));
  const response = { status };
  const request = { url, method: 'GET', headers: { 'x-request-id': 'trace-1' } };
  return {
    host: {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => request,
      }),
    } as never,
    status,
    json,
  };
}

describe('DomainExceptionFilter', () => {
  const filter = new DomainExceptionFilter();

  it('maps InvalidTokenError to 401', () => {
    const { host: h, status, json } = host();
    filter.catch(new InvalidTokenError(), h);
    expect(status).toHaveBeenCalledWith(HttpStatus.UNAUTHORIZED);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'INVALID_TOKEN', traceId: 'trace-1' }),
    );
  });

  it('maps AuditRecordNotFoundError to 404', () => {
    const { host: h, status } = host();
    filter.catch(new AuditRecordNotFoundError('e1'), h);
    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
  });

  it('maps MalformedEventError to 400', () => {
    const { host: h, status } = host();
    filter.catch(new MalformedEventError('bad'), h);
    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
  });

  it('maps a Nest HttpException using its status and message', () => {
    const { host: h, status, json } = host();
    filter.catch(new ForbiddenException('nope'), h);
    expect(status).toHaveBeenCalledWith(HttpStatus.FORBIDDEN);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'FORBIDDEN', message: 'nope' }),
    );
  });

  it('maps a string-response HttpException', () => {
    const { host: h, status } = host();
    const ex = new NotFoundException();
    jest.spyOn(ex, 'getResponse').mockReturnValue('plain');
    filter.catch(ex, h);
    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
  });

  it('maps an unknown error to 500 without leaking details', () => {
    const { host: h, status, json } = host();
    filter.catch(new Error('secret internals'), h);
    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
      }),
    );
  });
});
