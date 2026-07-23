import { UserController } from './user.controller';
import { AuthenticatedRequest } from '../guards/jwt-auth.guard';

describe('UserController', () => {
  const createUser = { execute: jest.fn() };
  const getUser = { execute: jest.fn() };
  const listUsers = { execute: jest.fn() };
  const updateUser = { execute: jest.fn() };
  const deleteUser = { execute: jest.fn() };
  const controller = new UserController(
    createUser as any,
    getUser as any,
    listUsers as any,
    updateUser as any,
    deleteUser as any,
  );

  const req = {
    headers: { 'x-request-id': 'trace-1' },
    ip: '203.0.113.9',
    auth: { subject: 'caller-1', roles: ['admin'] },
  } as unknown as AuthenticatedRequest;

  afterEach(() => jest.clearAllMocks());

  it('delegates create, propagating the caller as actor', async () => {
    createUser.execute.mockResolvedValue({ id: 'u-1' });
    await controller.create(
      { id: undefined, email: 'a@b.com', name: 'Ada L' },
      req,
    );
    expect(createUser.execute).toHaveBeenCalledWith({
      id: undefined,
      email: 'a@b.com',
      name: 'Ada L',
      actorUserId: 'caller-1',
      ip: '203.0.113.9',
      traceId: 'trace-1',
    });
  });

  it('delegates list with the query params', async () => {
    listUsers.execute.mockResolvedValue({ items: [] });
    await controller.list({ page: 2, pageSize: 10, active: true });
    expect(listUsers.execute).toHaveBeenCalledWith({
      page: 2,
      pageSize: 10,
      active: true,
    });
  });

  it('delegates getById', async () => {
    getUser.execute.mockResolvedValue({ id: 'u-1' });
    await controller.getById('u-1');
    expect(getUser.execute).toHaveBeenCalledWith('u-1');
  });

  it('delegates update, propagating the caller as actor', async () => {
    updateUser.execute.mockResolvedValue({ id: 'u-1' });
    await controller.update('u-1', { name: 'New Name' }, req);
    expect(updateUser.execute).toHaveBeenCalledWith({
      id: 'u-1',
      name: 'New Name',
      active: undefined,
      actorUserId: 'caller-1',
      ip: '203.0.113.9',
      traceId: 'trace-1',
    });
  });

  it('delegates delete, propagating the caller as actor', async () => {
    deleteUser.execute.mockResolvedValue({ status: 'deleted' });
    await controller.remove('u-1', req);
    expect(deleteUser.execute).toHaveBeenCalledWith({
      id: 'u-1',
      actorUserId: 'caller-1',
      ip: '203.0.113.9',
      traceId: 'trace-1',
    });
  });

  it('falls back to a null actor when no verified token is attached', async () => {
    createUser.execute.mockResolvedValue({ id: 'u-1' });
    const anon = {
      headers: {},
      ip: '203.0.113.9',
    } as unknown as AuthenticatedRequest;
    await controller.create({ email: 'a@b.com', name: 'Ada L' }, anon);
    expect(createUser.execute).toHaveBeenCalledWith(
      expect.objectContaining({ actorUserId: null }),
    );
  });
});
