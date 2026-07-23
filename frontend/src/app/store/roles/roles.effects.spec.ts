import { HttpErrorResponse } from '@angular/common/http';
import { Observable, firstValueFrom, of, throwError } from 'rxjs';
import { toArray } from 'rxjs/operators';
import { Role, UserRoles } from '../../core/models/role.model';
import { RoleService } from '../../core/services/role.service';
import { RolesActions } from './roles.actions';
import {
  assignRole$,
  loadRoles$,
  loadUserRoles$,
  refreshUserRolesAfterMutation$,
  revokeRole$,
} from './roles.effects';

function run(effect: unknown, action: unknown, ...deps: unknown[]): Promise<unknown[]> {
  const fn = effect as (a$: Observable<unknown>, ...d: unknown[]) => Observable<unknown>;
  return firstValueFrom(fn(of(action), ...deps).pipe(toArray()));
}

const role: Role = {
  id: 'r1',
  name: 'admin',
  description: '',
  permissions: [],
  createdAt: '',
  updatedAt: '',
};

describe('roles effects', () => {
  it('loadRoles$ maps the page items to loadRolesSuccess', async () => {
    const svc = {
      listRoles: () => of({ items: [role], total: 1, page: 1, pageSize: 50 }),
    } as unknown as RoleService;
    const out = await run(loadRoles$, RolesActions.loadRoles(), svc);
    const action = out[0] as ReturnType<typeof RolesActions.loadRolesSuccess>;
    expect(action.type).toBe(RolesActions.loadRolesSuccess.type);
    expect(action.roles).toHaveLength(1);
  });

  it('loadRoles$ maps errors to failure', async () => {
    const svc = {
      listRoles: () => throwError(() => new HttpErrorResponse({ status: 500 })),
    } as unknown as RoleService;
    const out = await run(loadRoles$, RolesActions.loadRoles(), svc);
    expect((out[0] as { type: string }).type).toBe(RolesActions.loadRolesFailure.type);
  });

  it('loadUserRoles$ maps the response roles', async () => {
    const res: UserRoles = { userId: 'u1', roles: [role] };
    const svc = { listUserRoles: () => of(res) } as unknown as RoleService;
    const out = await run(loadUserRoles$, RolesActions.loadUserRoles({ userId: 'u1' }), svc);
    const action = out[0] as ReturnType<typeof RolesActions.loadUserRolesSuccess>;
    expect(action.type).toBe(RolesActions.loadUserRolesSuccess.type);
    expect(action.userId).toBe('u1');
  });

  it('assignRole$ emits success', async () => {
    const svc = { assign: () => of({ userId: 'u1', roles: [] }) } as unknown as RoleService;
    const out = await run(assignRole$, RolesActions.assignRole({ userId: 'u1', roleId: 'r1' }), svc);
    expect((out[0] as { type: string }).type).toBe(RolesActions.assignRoleSuccess.type);
  });

  it('assignRole$ emits failure with a message', async () => {
    const svc = {
      assign: () => throwError(() => new HttpErrorResponse({ status: 403 })),
    } as unknown as RoleService;
    const out = await run(assignRole$, RolesActions.assignRole({ userId: 'u1', roleId: 'r1' }), svc);
    const action = out[0] as ReturnType<typeof RolesActions.assignRoleFailure>;
    expect(action.type).toBe(RolesActions.assignRoleFailure.type);
    expect(action.error).toContain('permisos');
  });

  it('revokeRole$ emits success', async () => {
    const svc = { revoke: () => of({ status: 'revoked' }) } as unknown as RoleService;
    const out = await run(revokeRole$, RolesActions.revokeRole({ userId: 'u1', roleId: 'r1' }), svc);
    expect((out[0] as { type: string }).type).toBe(RolesActions.revokeRoleSuccess.type);
  });

  it('refreshUserRolesAfterMutation$ reloads the user roles after a mutation', async () => {
    const out = await run(
      refreshUserRolesAfterMutation$,
      RolesActions.assignRoleSuccess({ userId: 'u1', roleId: 'r1' }),
    );
    const action = out[0] as ReturnType<typeof RolesActions.loadUserRoles>;
    expect(action.type).toBe(RolesActions.loadUserRoles.type);
    expect(action.userId).toBe('u1');
  });
});
