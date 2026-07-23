import { InternalUserRolesController } from './internal-user-roles.controller';

const USER = 'ce29b1a0-0000-4000-8000-000000000001';

describe('InternalUserRolesController', () => {
  const listUserRoles = { execute: jest.fn() };
  const controller = new InternalUserRolesController(listUserRoles as any);

  afterEach(() => jest.clearAllMocks());

  it('returns only the role names for the user', async () => {
    listUserRoles.execute.mockResolvedValue({
      userId: USER,
      roles: [
        { id: 'r1', name: 'admin', description: '', permissions: [], createdAt: '', updatedAt: '' },
        { id: 'r2', name: 'editor', description: '', permissions: [], createdAt: '', updatedAt: '' },
      ],
    });

    const result = await controller.list(USER);

    expect(listUserRoles.execute).toHaveBeenCalledWith(USER);
    expect(result).toEqual({ userId: USER, roles: ['admin', 'editor'] });
  });

  it('returns an empty list for a user with no roles', async () => {
    listUserRoles.execute.mockResolvedValue({ userId: USER, roles: [] });
    const result = await controller.list(USER);
    expect(result).toEqual({ userId: USER, roles: [] });
  });
});
