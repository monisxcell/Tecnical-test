import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideMockActions } from '@ngrx/effects/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { Subject } from 'rxjs';
import { AggregatedUser } from '../../core/models/user.model';
import { UsersActions } from '../../store/users/users.actions';
import {
  selectSelectedUser,
  selectUsersSaveError,
  selectUsersSaving,
} from '../../store/users/users.selectors';
import { UserForm } from './user-form';

const aggregated: AggregatedUser = {
  user: {
    id: 'u1',
    email: 'a@b.c',
    name: 'Ada',
    active: true,
    createdAt: '',
    updatedAt: '',
  },
  roles: null,
  degraded: false,
  warnings: [],
};

function setup(routeId: string | null): {
  fixture: ComponentFixture<UserForm>;
  component: UserForm;
  store: MockStore;
  actions$: Subject<unknown>;
} {
  const actions$ = new Subject<unknown>();
  TestBed.configureTestingModule({
    imports: [UserForm],
    providers: [
      provideMockStore(),
      provideMockActions(() => actions$),
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { paramMap: convertToParamMap(routeId ? { id: routeId } : {}) } },
      },
    ],
  });
  const store = TestBed.inject(MockStore);
  store.overrideSelector(selectSelectedUser, routeId ? aggregated : null);
  store.overrideSelector(selectUsersSaving, false);
  store.overrideSelector(selectUsersSaveError, null);

  const fixture = TestBed.createComponent(UserForm);
  return { fixture, component: fixture.componentInstance, store, actions$ };
}

describe('UserForm (create)', () => {
  it('starts in create mode with an invalid form', () => {
    const { fixture, component } = setup(null);
    fixture.detectChanges();
    expect(component.isEdit).toBe(false);
    expect(component.form.invalid).toBe(true);
  });

  it('does not dispatch when the form is invalid', () => {
    const { fixture, component, store } = setup(null);
    fixture.detectChanges();
    const dispatch = jest.spyOn(store, 'dispatch');
    component.submit();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('dispatches createUser with the email + name payload', () => {
    const { fixture, component, store } = setup(null);
    fixture.detectChanges();
    const dispatch = jest.spyOn(store, 'dispatch');
    component.form.setValue({ email: 'new@x.io', name: 'Grace', active: true });
    component.submit();
    expect(dispatch).toHaveBeenCalledWith(
      UsersActions.createUser({ payload: { email: 'new@x.io', name: 'Grace' } }),
    );
  });

  it('navigates to the list once creation succeeds', () => {
    const { fixture, actions$ } = setup(null);
    const router = TestBed.inject(Router);
    const navigate = jest.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    actions$.next(UsersActions.createUserSuccess({ user: aggregated.user }));
    expect(navigate).toHaveBeenCalledWith(['/users']);
  });
});

describe('UserForm (edit)', () => {
  it('prefills from the selected user and disables email', () => {
    const { fixture, component, store } = setup('u1');
    const dispatch = jest.spyOn(store, 'dispatch');
    fixture.detectChanges();
    expect(component.isEdit).toBe(true);
    expect(dispatch).toHaveBeenCalledWith(UsersActions.loadUser({ id: 'u1' }));
    expect(component.form.getRawValue()).toEqual({ email: 'a@b.c', name: 'Ada', active: true });
    expect(component.form.controls.email.disabled).toBe(true);
  });

  it('dispatches updateUser with name + active', () => {
    const { fixture, component, store } = setup('u1');
    fixture.detectChanges();
    const dispatch = jest.spyOn(store, 'dispatch');
    component.form.patchValue({ name: 'Ada L.', active: false });
    component.submit();
    expect(dispatch).toHaveBeenCalledWith(
      UsersActions.updateUser({ id: 'u1', payload: { name: 'Ada L.', active: false } }),
    );
  });
});
