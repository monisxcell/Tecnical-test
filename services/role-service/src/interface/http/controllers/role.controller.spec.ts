import { AuthenticatedRequest } from '../guards/jwt-auth.guard';
import { RoleController } from './role.controller';

describe('RoleController', () => {
  const createRole = { execute: jest.fn() };
  const getRole = { execute: jest.fn() };
  const listRoles = { execute: jest.fn() };
  const updateRole = { execute: jest.fn() };
  const deleteRole = { execute: jest.fn() };
  const controller = new RoleController(
    createRole as any,
    getRole as any,
    listRoles as any,
    updateRole as any,
    deleteRole as any,
  );

  const req = {
    headers: { 'x-request-id': 'trace-1' },
    ip: '203.0.113.9',
    auth: { subject: 'admin-1', roles: ['admin'] },
  } as unknown as AuthenticatedRequest;

  afterEach(() => jest.clearAllMocks());

  it('delegates create with actor, ip and traceId', async () => {
    createRole.execute.mockResolvedValue({ id: 'r-1' });
    await controller.create(
      { name: 'editor', description: 'd', permissions: ['user:read'] },
      req,
    );
    expect(createRole.execute).toHaveBeenCalledWith({
      name: 'editor',
      description: 'd',
      permissions: ['user:read'],
      actorUserId: 'admin-1',
      ip: '203.0.113.9',
      traceId: 'trace-1',
    });
  });

  it('delegates list', async () => {
    listRoles.execute.mockResolvedValue({ items: [] });
    await controller.list({ page: 2, pageSize: 10 });
    expect(listRoles.execute).toHaveBeenCalledWith({ page: 2, pageSize: 10 });
  });

  it('delegates getById', async () => {
    getRole.execute.mockResolvedValue({ id: 'r-1' });
    await controller.getById('r-1');
    expect(getRole.execute).toHaveBeenCalledWith('r-1');
  });

  it('delegates update', async () => {
    updateRole.execute.mockResolvedValue({ id: 'r-1' });
    await controller.update('r-1', { description: 'new' }, req);
    expect(updateRole.execute).toHaveBeenCalledWith({
      id: 'r-1',
      description: 'new',
      permissions: undefined,
      actorUserId: 'admin-1',
      ip: '203.0.113.9',
      traceId: 'trace-1',
    });
  });

  it('delegates delete', async () => {
    deleteRole.execute.mockResolvedValue({ status: 'deleted' });
    await controller.remove('r-1', req);
    expect(deleteRole.execute).toHaveBeenCalledWith({
      id: 'r-1',
      actorUserId: 'admin-1',
      ip: '203.0.113.9',
      traceId: 'trace-1',
    });
  });
});
