import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { UserProfile } from '../../core/models/user.model';
import { UsersActions } from '../../store/users/users.actions';
import {
  selectTotalPages,
  selectUsers,
  selectUsersActionMessage,
  selectUsersError,
  selectUsersLoading,
  selectUsersPage,
  selectUsersSaveError,
} from '../../store/users/users.selectors';
import { UserList } from './user-list';

const user: UserProfile = {
  id: 'u1',
  email: 'a@b.c',
  name: 'Ada',
  active: true,
  createdAt: '',
  updatedAt: '',
};

describe('UserList', () => {
  let fixture: ComponentFixture<UserList>;
  let component: UserList;
  let store: MockStore;
  let dispatch: jest.SpyInstance;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserList],
      providers: [provideMockStore(), provideRouter([])],
    }).compileComponents();

    store = TestBed.inject(MockStore);
    store.overrideSelector(selectUsers, [user]);
    store.overrideSelector(selectUsersLoading, false);
    store.overrideSelector(selectUsersError, null);
    store.overrideSelector(selectUsersSaveError, null);
    store.overrideSelector(selectUsersActionMessage, null);
    store.overrideSelector(selectUsersPage, 1);
    store.overrideSelector(selectTotalPages, 3);

    fixture = TestBed.createComponent(UserList);
    component = fixture.componentInstance;
    dispatch = jest.spyOn(store, 'dispatch');
  });

  it('loads the first page on init', () => {
    fixture.detectChanges();
    expect(dispatch).toHaveBeenCalledWith(
      UsersActions.loadUsers({ query: { page: 1, pageSize: 10 } }),
    );
  });

  it('renders a user row', () => {
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Ada');
    expect(text).toContain('a@b.c');
    expect(text).toContain('Activo');
  });

  it('changes page within bounds', () => {
    fixture.detectChanges();
    dispatch.mockClear();
    component.changePage(1, 1, 3);
    expect(dispatch).toHaveBeenCalledWith(
      UsersActions.loadUsers({ query: { page: 2, pageSize: 10 } }),
    );
  });

  it('does not page past the last page', () => {
    fixture.detectChanges();
    dispatch.mockClear();
    component.changePage(3, 1, 3);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('dispatches delete after confirmation', () => {
    const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(true);
    fixture.detectChanges();
    dispatch.mockClear();
    component.remove('u1', 'Ada');
    expect(dispatch).toHaveBeenCalledWith(UsersActions.deleteUser({ id: 'u1' }));
    confirmSpy.mockRestore();
  });

  it('skips delete when confirmation is cancelled', () => {
    const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(false);
    fixture.detectChanges();
    dispatch.mockClear();
    component.remove('u1', 'Ada');
    expect(dispatch).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });
});
