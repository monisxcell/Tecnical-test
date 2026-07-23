import { PagedUsers, UserProfile } from '../../core/models/user.model';
import { AggregatedUser } from '../../core/models/user.model';
import { UsersActions } from './users.actions';
import { usersReducer } from './users.reducer';
import { initialUsersState } from './users.state';
import {
  selectSelectedError,
  selectSelectedLoading,
  selectSelectedUser,
  selectTotalPages,
  selectUsersActionMessage,
  selectUsersError,
  selectUsersPageSize,
  selectUsersSaveError,
  selectUsersSaving,
  selectUsersTotal,
} from './users.selectors';

const userA: UserProfile = {
  id: 'a',
  email: 'a@b.c',
  name: 'Ada',
  active: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const page: PagedUsers = { items: [userA], total: 25, page: 2, pageSize: 10 };

describe('usersReducer', () => {
  it('sets loading and paging on loadUsers', () => {
    const state = usersReducer(initialUsersState, UsersActions.loadUsers({ query: { page: 2, pageSize: 10 } }));
    expect(state.loading).toBe(true);
    expect(state.page).toBe(2);
  });

  it('stores the page on success', () => {
    const state = usersReducer(initialUsersState, UsersActions.loadUsersSuccess({ page }));
    expect(state.items).toHaveLength(1);
    expect(state.total).toBe(25);
    expect(state.loading).toBe(false);
  });

  it('records an error on failure', () => {
    const state = usersReducer(initialUsersState, UsersActions.loadUsersFailure({ error: 'boom' }));
    expect(state.error).toBe('boom');
    expect(state.loading).toBe(false);
  });

  it('flags saving on a mutation and clears it on success', () => {
    const saving = usersReducer(initialUsersState, UsersActions.createUser({ payload: { email: 'x@y.z', name: 'X' } }));
    expect(saving.saving).toBe(true);
    const done = usersReducer(saving, UsersActions.createUserSuccess({ user: userA }));
    expect(done.saving).toBe(false);
    expect(done.actionMessage).toContain('creado');
  });

  it('patches an updated user in the list', () => {
    const seeded = usersReducer(initialUsersState, UsersActions.loadUsersSuccess({ page }));
    const updated: UserProfile = { ...userA, name: 'Ada L.' };
    const state = usersReducer(seeded, UsersActions.updateUserSuccess({ user: updated }));
    expect(state.items[0].name).toBe('Ada L.');
  });

  it('marks a deleted user inactive in the list', () => {
    const seeded = usersReducer(initialUsersState, UsersActions.loadUsersSuccess({ page }));
    const state = usersReducer(seeded, UsersActions.deleteUserSuccess({ id: 'a' }));
    expect(state.items[0].active).toBe(false);
  });

  it('computes total pages from total and pageSize', () => {
    const seeded = usersReducer(initialUsersState, UsersActions.loadUsersSuccess({ page }));
    expect(selectTotalPages({ users: seeded } as never)).toBe(3);
  });

  it('falls back to a single page when pageSize is zero', () => {
    const s = { users: { ...initialUsersState, total: 5, pageSize: 0 } } as never;
    expect(selectTotalPages(s)).toBe(1);
  });

  it('handles the selected-user lifecycle (load / success / clear)', () => {
    const loading = usersReducer(initialUsersState, UsersActions.loadUser({ id: 'a' }));
    expect(loading.selectedLoading).toBe(true);
    const aggregated: AggregatedUser = { user: userA, roles: null, degraded: false, warnings: [] };
    const loaded = usersReducer(loading, UsersActions.loadUserSuccess({ aggregated }));
    expect(loaded.selected).toEqual(aggregated);
    expect(loaded.selectedLoading).toBe(false);
    const cleared = usersReducer(loaded, UsersActions.clearSelectedUser());
    expect(cleared.selected).toBeNull();
  });

  it('records a selected-user load error', () => {
    const state = usersReducer(initialUsersState, UsersActions.loadUserFailure({ error: 'nope' }));
    expect(state.selectedError).toBe('nope');
    expect(state.selectedLoading).toBe(false);
  });

  it('captures mutation errors and clears messages', () => {
    const errored = usersReducer(initialUsersState, UsersActions.updateUserFailure({ error: 'bad' }));
    expect(errored.saveError).toBe('bad');
    const cleared = usersReducer(errored, UsersActions.clearMessages());
    expect(cleared.saveError).toBeNull();
  });

  it('patches the selected user when it matches the updated one', () => {
    const aggregated: AggregatedUser = { user: userA, roles: null, degraded: false, warnings: [] };
    const withSelected = usersReducer(initialUsersState, UsersActions.loadUserSuccess({ aggregated }));
    const updated = { ...userA, name: 'Renamed' };
    const state = usersReducer(withSelected, UsersActions.updateUserSuccess({ user: updated }));
    expect(state.selected?.user.name).toBe('Renamed');
  });

  it('exposes state through selectors', () => {
    const seeded = usersReducer(initialUsersState, UsersActions.loadUsersSuccess({ page }));
    const s = { users: { ...seeded, error: 'e', saving: true, saveError: 'x', actionMessage: 'm', selected: null, selectedLoading: true, selectedError: 'se' } } as never;
    expect(selectUsersTotal(s)).toBe(25);
    expect(selectUsersPageSize(s)).toBe(10);
    expect(selectUsersError(s)).toBe('e');
    expect(selectUsersSaving(s)).toBe(true);
    expect(selectUsersSaveError(s)).toBe('x');
    expect(selectUsersActionMessage(s)).toBe('m');
    expect(selectSelectedUser(s)).toBeNull();
    expect(selectSelectedLoading(s)).toBe(true);
    expect(selectSelectedError(s)).toBe('se');
  });
});
