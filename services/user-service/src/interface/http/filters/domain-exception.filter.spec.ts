import { BadRequestException, HttpStatus } from '@nestjs/common';
import {
  EmailAlreadyInUseError,
  InvalidEmailError,
  InvalidTokenError,
  InvalidUserNameError,
  UserAlreadyInactiveError,
  UserNotFoundError,
} from '../../../domain/errors/domain-error';
import { DomainExceptionFilter } from './domain-exception.filter';

function makeHost() {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const response = { status };
  const request = { url: '/api/users', method: 'POST', headers: { 'x-request-id': 't1' } };
  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as never;
  return { host, status, json };
}

describe('DomainExceptionFilter', () => {
  const filter = new DomainExceptionFilter();

  it.each([
    [new UserNotFoundError('x'), HttpStatus.NOT_FOUND, 'USER_NOT_FOUND'],
    [new EmailAlreadyInUseError(), HttpStatus.CONFLICT, 'EMAIL_ALREADY_IN_USE'],
    [
      new UserAlreadyInactiveError(),
      HttpStatus.CONFLICT,
      'USER_ALREADY_INACTIVE',
    ],
    [new InvalidEmailError('x'), HttpStatus.BAD_REQUEST, 'INVALID_EMAIL'],
    [new InvalidUserNameError('x'), HttpStatus.BAD_REQUEST, 'INVALID_USER_NAME'],
    [new InvalidTokenError(), HttpStatus.UNAUTHORIZED, 'INVALID_TOKEN'],
  ])('maps %s to the right status and code', (error, status, code) => {
    const { host, status: statusFn, json } = makeHost();
    filter.catch(error, host);
    expect(statusFn).toHaveBeenCalledWith(status);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: status, code, traceId: 't1' }),
    );
  });

  it('maps a Nest HttpException', () => {
    const { host, status, json } = makeHost();
    filter.catch(new BadRequestException('bad'), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'BAD_REQUEST' }),
    );
  });

  it('maps an unknown error to a 500 without leaking details', () => {
    const { host, status, json } = makeHost();
    filter.catch(new Error('boom'), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
      }),
    );
  });
});
