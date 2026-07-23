import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideMockActions } from '@ngrx/effects/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { Subject, of } from 'rxjs';
import { Role } from '../../core/models/role.model';
import { AggregatedUser } from '../../core/models/user.model';
import { selectIsAdmin } from '../../store/auth/auth.selectors';
import { RolesActions } from '../../store/roles/roles.actions';
import {
  selectAssignableRoles,
  selectRolesMessage,
  selectRolesMutating,
  selectRolesMutationError,
  selectUserRoles,
  selectUserRolesError,
  selectUserRolesLoading,
} from '../../store/roles/roles.selectors';
import { UsersActions } from '../../store/users/users.actions';
import {
  selectSelectedError,
  selectSelectedLoading,
  selectSelectedUser,
} from '../../store/users/users.selectors';
import { UserDetail } from './user-detail';

const role: Role = {
  id: 'r1',
  name: 'admin',
  description: '',
  permissions: [],
  createdAt: '',
  updatedAt: '',
};

const aggregated: AggregatedUser = {
  user: { id: 'u1', email: 'a@b.c', name: 'Ada', active: true, createdAt: '', updatedAt: '' },
  roles: [role],
  degraded: false,
  warnings: [],
};

function setup(isAdmin: boolean): {
  fixture: ComponentFixture<UserDetail>;
  component: UserDetail;
  store: MockStore;
  actions$: Subject<unknown>;
} {
  const actions$ = new Subject<unknown>();
  TestBed.configureTestingModule({
    imports: [UserDetail],
    providers: [
      provideMockStore(),
      provideMockActions(() => actions$),
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 'u1' })) } },
    ],
  });
  const store = TestBed.inject(MockStore);
  store.overrideSelector(selectSelectedUser, aggregated);
  store.overrideSelector(selectSelectedLoading, false);
  store.overrideSelector(selectSelectedError, null);
  store.overrideSelector(selectIsAdmin, isAdmin);
  store.overrideSelector(selectUserRoles, [role]);
  store.overrideSelector(selectUserRolesLoading, false);
  store.overrideSelector(selectUserRolesError, null);
  store.overrideSelector(selectAssignableRoles, []);
  store.overrideSelector(selectRolesMutating, false);
  store.overrideSelector(selectRolesMutationError, null);
  store.overrideSelector(selectRolesMessage, null);

  const fixture = TestBed.createComponent(UserDetail);
  return { fixture, component: fixture.componentInstance, store, actions$ };
}

describe('UserDetail', () => {
  it('loads the profile and (for admins) the role catalog + user roles', () => {
    const { fixture, store } = setup(true);
    const dispatch = jest.spyOn(store, 'dispatch');
    fixture.detectChanges();
    expect(dispatch).toHaveBeenCalledWith(UsersActions.loadUser({ id: 'u1' }));
    expect(dispatch).toHaveBeenCalledWith(RolesActions.loadRoles());
    expect(dispatch).toHaveBeenCalledWith(RolesActions.loadUserRoles({ userId: 'u1' }));
  });

  it('does not load roles for a non-admin', () => {
    const { fixture, store } = setup(false);
    const dispatch = jest.spyOn(store, 'dispatch');
    fixture.detectChanges();
    expect(dispatch).toHaveBeenCalledWith(UsersActions.loadUser({ id: 'u1' }));
    expect(dispatch).not.toHaveBeenCalledWith(RolesActions.loadRoles());
  });

  it('renders the profile and role management panel for admins', () => {
    const { fixture } = setup(true);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Ada');
    expect(text).toContain('Roles asignados');
  });

  it('hides the role panel for a non-admin', () => {
    const { fixture } = setup(false);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Roles asignados',
    );
  });

  it('dispatches assignRole and clears the select on success', () => {
    const { fixture, component, store, actions$ } = setup(true);
    fixture.detectChanges();
    const dispatch = jest.spyOn(store, 'dispatch');
    component.roleToAssign.setValue('r2');
    component.assign();
    expect(dispatch).toHaveBeenCalledWith(
      RolesActions.assignRole({ userId: 'u1', roleId: 'r2' }),
    );
    // Value is cleared only when the success action arrives, not optimistically.
    expect(component.roleToAssign.value).toBe('r2');
    actions$.next(RolesActions.assignRoleSuccess({ userId: 'u1', roleId: 'r2' }));
    expect(component.roleToAssign.value).toBe('');
  });

  it('dispatches revokeRole', () => {
    const { fixture, component, store } = setup(true);
    fixture.detectChanges();
    const dispatch = jest.spyOn(store, 'dispatch');
    component.revoke('r1');
    expect(dispatch).toHaveBeenCalledWith(
      RolesActions.revokeRole({ userId: 'u1', roleId: 'r1' }),
    );
  });

  it('clears the selected user on destroy', () => {
    const { fixture, store } = setup(true);
    fixture.detectChanges();
    const dispatch = jest.spyOn(store, 'dispatch');
    fixture.destroy();
    expect(dispatch).toHaveBeenCalledWith(UsersActions.clearSelectedUser());
  });
});
