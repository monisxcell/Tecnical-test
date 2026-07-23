import { Role } from '../../core/models/role.model';
import { RolesActions } from './roles.actions';
import { rolesReducer } from './roles.reducer';
import { initialRolesState } from './roles.state';
import {
  selectAssignableRoles,
  selectRolesError,
  selectRolesMessage,
  selectRolesMutating,
  selectRolesMutationError,
  selectUserRoles,
  selectUserRolesError,
  selectUserRolesLoading,
} from './roles.selectors';

function role(id: string, name: string): Role {
  return {
    id,
    name,
    description: '',
    permissions: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('roles reducer + selectors', () => {
  it('stores the role catalog', () => {
    const roles = [role('1', 'admin'), role('2', 'editor')];
    const state = rolesReducer(initialRolesState, RolesActions.loadRolesSuccess({ roles }));
    expect(state.roles).toHaveLength(2);
    expect(state.loading).toBe(false);
  });

  it('stores a user\'s roles', () => {
    const state = rolesReducer(
      initialRolesState,
      RolesActions.loadUserRolesSuccess({ userId: 'u1', roles: [role('1', 'admin')] }),
    );
    expect(state.userRoles).toHaveLength(1);
    expect(state.userId).toBe('u1');
  });

  it('excludes already-assigned roles from the assignable set', () => {
    const catalog = rolesReducer(
      initialRolesState,
      RolesActions.loadRolesSuccess({ roles: [role('1', 'admin'), role('2', 'editor')] }),
    );
    const withUserRoles = rolesReducer(
      catalog,
      RolesActions.loadUserRolesSuccess({ userId: 'u1', roles: [role('1', 'admin')] }),
    );
    const assignable = selectAssignableRoles({ roles: withUserRoles } as never);
    expect(assignable).toHaveLength(1);
    expect(assignable[0].name).toBe('editor');
  });

  it('flags mutating during assign and clears it on success', () => {
    const mutating = rolesReducer(initialRolesState, RolesActions.assignRole({ userId: 'u1', roleId: '1' }));
    expect(mutating.mutating).toBe(true);
    const done = rolesReducer(mutating, RolesActions.assignRoleSuccess({ userId: 'u1', roleId: '1' }));
    expect(done.mutating).toBe(false);
    expect(done.message).toContain('asignado');
  });

  it('sets loading / error flags across the load lifecycle', () => {
    const loading = rolesReducer(initialRolesState, RolesActions.loadRoles());
    expect(loading.loading).toBe(true);
    const failed = rolesReducer(loading, RolesActions.loadRolesFailure({ error: 'boom' }));
    expect(failed.error).toBe('boom');

    const urLoading = rolesReducer(initialRolesState, RolesActions.loadUserRoles({ userId: 'u1' }));
    expect(urLoading.userRolesLoading).toBe(true);
    const urFailed = rolesReducer(urLoading, RolesActions.loadUserRolesFailure({ error: 'x' }));
    expect(urFailed.userRolesError).toBe('x');
  });

  it('handles revoke success and mutation failure + clearMessages', () => {
    const revoked = rolesReducer(initialRolesState, RolesActions.revokeRoleSuccess({ userId: 'u1', roleId: '1' }));
    expect(revoked.message).toContain('revocado');
    const failed = rolesReducer(initialRolesState, RolesActions.revokeRoleFailure({ error: 'no' }));
    expect(failed.mutationError).toBe('no');
    const cleared = rolesReducer(failed, RolesActions.clearMessages());
    expect(cleared.mutationError).toBeNull();
  });

  it('exposes state through selectors', () => {
    const s = {
      roles: {
        roles: [role('1', 'admin')],
        loading: false,
        error: 'e',
        userId: 'u1',
        userRoles: [role('1', 'admin')],
        userRolesLoading: true,
        userRolesError: 'ue',
        mutating: true,
        mutationError: 'me',
        message: 'msg',
      },
    } as never;
    expect(selectRolesError(s)).toBe('e');
    expect(selectUserRoles(s)).toHaveLength(1);
    expect(selectUserRolesLoading(s)).toBe(true);
    expect(selectUserRolesError(s)).toBe('ue');
    expect(selectRolesMutating(s)).toBe(true);
    expect(selectRolesMutationError(s)).toBe('me');
    expect(selectRolesMessage(s)).toBe('msg');
  });
});
