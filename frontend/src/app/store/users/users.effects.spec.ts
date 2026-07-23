import { HttpErrorResponse } from '@angular/common/http';
import { Observable, firstValueFrom, of, throwError } from 'rxjs';
import { toArray } from 'rxjs/operators';
import { PagedUsers } from '../../core/models/user.model';
import { UserService } from '../../core/services/user.service';
import { UsersActions } from './users.actions';
import { createUser$, deleteUser$, loadUser$, loadUsers$, updateUser$ } from './users.effects';

function run(effect: unknown, action: unknown, ...deps: unknown[]): Promise<unknown[]> {
  const fn = effect as (a$: Observable<unknown>, ...d: unknown[]) => Observable<unknown>;
  return firstValueFrom(fn(of(action), ...deps).pipe(toArray()));
}

const page: PagedUsers = { items: [], total: 0, page: 1, pageSize: 10 };

describe('users effects', () => {
  it('loadUsers$ emits success with the page', async () => {
    const users = { list: () => of(page) } as unknown as UserService;
    const out = await run(loadUsers$, UsersActions.loadUsers({ query: {} }), users);
    expect((out[0] as { type: string }).type).toBe(UsersActions.loadUsersSuccess.type);
  });

  it('loadUsers$ emits failure with a message on error', async () => {
    const users = {
      list: () => throwError(() => new HttpErrorResponse({ status: 403 })),
    } as unknown as UserService;
    const out = await run(loadUsers$, UsersActions.loadUsers({ query: {} }), users);
    const action = out[0] as ReturnType<typeof UsersActions.loadUsersFailure>;
    expect(action.type).toBe(UsersActions.loadUsersFailure.type);
    expect(action.error).toContain('permisos');
  });

  it('createUser$ emits success', async () => {
    const created = {
      id: 'x',
      email: 'x@y.z',
      name: 'X',
      active: true,
      createdAt: '',
      updatedAt: '',
    };
    const users = { create: () => of(created) } as unknown as UserService;
    const out = await run(
      createUser$,
      UsersActions.createUser({ payload: { email: 'x@y.z', name: 'X' } }),
      users,
    );
    expect((out[0] as { type: string }).type).toBe(UsersActions.createUserSuccess.type);
  });

  it('deleteUser$ emits success with the id', async () => {
    const users = { remove: () => of({ status: 'deleted' }) } as unknown as UserService;
    const out = await run(deleteUser$, UsersActions.deleteUser({ id: 'x' }), users);
    const action = out[0] as ReturnType<typeof UsersActions.deleteUserSuccess>;
    expect(action.type).toBe(UsersActions.deleteUserSuccess.type);
    expect(action.id).toBe('x');
  });

  it('loadUser$ emits the aggregated view on success', async () => {
    const aggregated = { user: {}, roles: null, degraded: false, warnings: [] };
    const users = { getAggregated: () => of(aggregated) } as unknown as UserService;
    const out = await run(loadUser$, UsersActions.loadUser({ id: 'x' }), users);
    expect((out[0] as { type: string }).type).toBe(UsersActions.loadUserSuccess.type);
  });

  it('loadUser$ emits failure on error', async () => {
    const users = {
      getAggregated: () => throwError(() => new HttpErrorResponse({ status: 404 })),
    } as unknown as UserService;
    const out = await run(loadUser$, UsersActions.loadUser({ id: 'x' }), users);
    expect((out[0] as { type: string }).type).toBe(UsersActions.loadUserFailure.type);
  });

  it('updateUser$ emits success', async () => {
    const updated = {
      id: 'x',
      email: 'x@y.z',
      name: 'X2',
      active: false,
      createdAt: '',
      updatedAt: '',
    };
    const users = { update: () => of(updated) } as unknown as UserService;
    const out = await run(
      updateUser$,
      UsersActions.updateUser({ id: 'x', payload: { name: 'X2' } }),
      users,
    );
    expect((out[0] as { type: string }).type).toBe(UsersActions.updateUserSuccess.type);
  });
});
