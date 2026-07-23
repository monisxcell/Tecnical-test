import {
  BadRequestException,
  ForbiddenException,
  HttpStatus,
} from '@nestjs/common';
import {
  EmailAlreadyRegisteredError,
  InvalidCredentialsError,
  InvalidEmailError,
  InvalidTokenError,
} from '../../../domain/errors/domain-error';
import { DomainExceptionFilter } from './domain-exception.filter';

function makeHost(url = '/api/auth/login') {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const response = { status };
  const request = { method: 'POST', url, headers: {} };
  return {
    host: {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => request,
      }),
    },
    status,
    json,
  } as any;
}

describe('DomainExceptionFilter', () => {
  const filter = new DomainExceptionFilter();

  it('maps InvalidCredentialsError to 401', () => {
    const { host, status, json } = makeHost();
    filter.catch(new InvalidCredentialsError(), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.UNAUTHORIZED);
    expect(json.mock.calls[0][0]).toMatchObject({
      statusCode: 401,
      code: 'INVALID_CREDENTIALS',
    });
  });

  it('maps InvalidTokenError to 401', () => {
    const { host, status } = makeHost();
    filter.catch(new InvalidTokenError(), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.UNAUTHORIZED);
  });

  it('maps EmailAlreadyRegisteredError to 409', () => {
    const { host, status } = makeHost();
    filter.catch(new EmailAlreadyRegisteredError(), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
  });

  it('maps validation domain errors to 400', () => {
    const { host, status } = makeHost();
    filter.catch(new InvalidEmailError('x'), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
  });

  it('passes through HttpException status and code', () => {
    const { host, status, json } = makeHost();
    filter.catch(new ForbiddenException('nope'), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.FORBIDDEN);
    expect(json.mock.calls[0][0]).toMatchObject({ code: 'FORBIDDEN' });
  });

  it('extracts message array from HttpException response object', () => {
    const { host, json } = makeHost();
    filter.catch(
      new BadRequestException({ message: ['email must be valid'] }),
      host,
    );
    expect(json.mock.calls[0][0].message).toEqual(['email must be valid']);
  });

  it('maps unknown errors to 500 without leaking details', () => {
    const { host, status, json } = makeHost();
    filter.catch(new Error('boom with secret'), host);
    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json.mock.calls[0][0].message).toBe('Internal server error');
  });
});
