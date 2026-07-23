import { AuthenticatedRequest } from '../guards/jwt-auth.guard';
import { UserRolesController } from './user-roles.controller';

const USER = 'ce29b1a0-0000-4000-8000-000000000001';
const ROLE = 'ce29b1a0-0000-4000-8000-000000000002';

describe('UserRolesController', () => {
  const assignRole = { execute: jest.fn() };
  const revokeRole = { execute: jest.fn() };
  const listUserRoles = { execute: jest.fn() };
  const controller = new UserRolesController(
    assignRole as any,
    revokeRole as any,
    listUserRoles as any,
  );

  const req = {
    headers: { 'x-request-id': 'trace-1' },
    ip: '203.0.113.9',
    auth: { subject: 'admin-1', roles: ['admin'] },
  } as unknown as AuthenticatedRequest;

  afterEach(() => jest.clearAllMocks());

  it('delegates list of a user roles', async () => {
    listUserRoles.execute.mockResolvedValue({ userId: USER, roles: [] });
    await controller.list(USER);
    expect(listUserRoles.execute).toHaveBeenCalledWith(USER);
  });

  it('delegates assign with actor context', async () => {
    assignRole.execute.mockResolvedValue({ status: 'assigned' });
    await controller.assign(USER, ROLE, req);
    expect(assignRole.execute).toHaveBeenCalledWith({
      userId: USER,
      roleId: ROLE,
      actorUserId: 'admin-1',
      ip: '203.0.113.9',
      traceId: 'trace-1',
    });
  });

  it('delegates revoke with actor context', async () => {
    revokeRole.execute.mockResolvedValue({ status: 'revoked' });
    await controller.revoke(USER, ROLE, req);
    expect(revokeRole.execute).toHaveBeenCalledWith({
      userId: USER,
      roleId: ROLE,
      actorUserId: 'admin-1',
      ip: '203.0.113.9',
      traceId: 'trace-1',
    });
  });
});
