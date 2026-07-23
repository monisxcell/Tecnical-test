import { Request } from 'express';
import { AuthController } from './auth.controller';
import { AuthenticatedRequest } from '../guards/access-token.guard';

describe('AuthController', () => {
  const register = { execute: jest.fn() };
  const login = { execute: jest.fn() };
  const refresh = { execute: jest.fn() };
  const logout = { execute: jest.fn() };
  const controller = new AuthController(
    register as any,
    login as any,
    refresh as any,
    logout as any,
  );

  const req = {
    headers: { 'x-request-id': 'trace-1' },
    ip: '203.0.113.9',
  } as unknown as Request;

  afterEach(() => jest.clearAllMocks());

  it('delegates register to the use case with ip/traceId and returns a generic result', async () => {
    register.execute.mockResolvedValue({ status: 'accepted' });
    const result = await controller.register(
      { email: 'a@b.com', password: 'secret123' },
      req,
    );
    expect(register.execute).toHaveBeenCalledWith({
      email: 'a@b.com',
      password: 'secret123',
      ip: '203.0.113.9',
      traceId: 'trace-1',
    });
    expect(result).toEqual({ status: 'accepted' });
  });

  it('delegates login with ip and traceId from the request', async () => {
    login.execute.mockResolvedValue({ accessToken: 'a' });
    await controller.login({ email: 'a@b.com', password: 'x' }, req);
    expect(login.execute).toHaveBeenCalledWith({
      email: 'a@b.com',
      password: 'x',
      ip: '203.0.113.9',
      traceId: 'trace-1',
    });
  });

  it('delegates refresh', async () => {
    refresh.execute.mockResolvedValue({ accessToken: 'a' });
    await controller.refresh({ refreshToken: 'rt' }, req);
    expect(refresh.execute).toHaveBeenCalledWith({
      refreshToken: 'rt',
      ip: '203.0.113.9',
      traceId: 'trace-1',
    });
  });

  it('delegates logout using the token attached by the guard', async () => {
    const authReq = {
      accessToken: 'at',
    } as unknown as AuthenticatedRequest;
    await controller.logout({ refreshToken: 'rt' }, authReq);
    expect(logout.execute).toHaveBeenCalledWith({
      accessToken: 'at',
      refreshToken: 'rt',
    });
  });

  it('passes null refreshToken to logout when omitted', async () => {
    const authReq = {
      accessToken: 'at',
    } as unknown as AuthenticatedRequest;
    await controller.logout({}, authReq);
    expect(logout.execute).toHaveBeenCalledWith({
      accessToken: 'at',
      refreshToken: null,
    });
  });
});
