import { BadRequestException, HttpStatus } from '@nestjs/common';
import {
  InvalidPermissionError,
  InvalidTokenError,
  RoleAlreadyAssignedError,
  RoleAssignmentNotFoundError,
  RoleInUseError,
  RoleNameAlreadyInUseError,
  RoleNotFoundError,
} from '../../../domain/errors/domain-error';
import { DomainExceptionFilter } from './domain-exception.filter';

function host(url = '/api/roles') {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const response = { status };
  const request = { url, method: 'POST', headers: { 'x-request-id': 't1' } };
  return {
    json,
    status,
    host: {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => request,
      }),
    } as any,
  };
}

describe('DomainExceptionFilter', () => {
  const filter = new DomainExceptionFilter();

  it('maps RoleNotFoundError to 404 with its code and traceId', () => {
    const { host: h, status, json } = host();
    filter.catch(new RoleNotFoundError('r-1'), h);
    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'ROLE_NOT_FOUND', traceId: 't1' }),
    );
  });

  it('maps RoleAssignmentNotFoundError to 404', () => {
    const { host: h, status } = host();
    filter.catch(new RoleAssignmentNotFoundError(), h);
    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
  });

  it('maps conflict errors to 409', () => {
    for (const err of [
      new RoleNameAlreadyInUseError('admin'),
      new RoleAlreadyAssignedError(),
      new RoleInUseError('r-1', 2),
    ]) {
      const { host: h, status } = host();
      filter.catch(err, h);
      expect(status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    }
  });

  it('maps validation domain errors to 400', () => {
    const { host: h, status } = host();
    filter.catch(new InvalidPermissionError('x'), h);
    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
  });

  it('maps InvalidTokenError to 401', () => {
    const { host: h, status } = host();
    filter.catch(new InvalidTokenError(), h);
    expect(status).toHaveBeenCalledWith(HttpStatus.UNAUTHORIZED);
  });

  it('passes through Nest HttpExceptions', () => {
    const { host: h, status, json } = host();
    filter.catch(new BadRequestException('bad dto'), h);
    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'BAD_REQUEST' }),
    );
  });

  it('maps unknown errors to 500 without leaking details', () => {
    const { host: h, status, json } = host();
    filter.catch(new Error('boom'), h);
    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
      }),
    );
  });
});
