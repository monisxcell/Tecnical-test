import { createReducer, on } from '@ngrx/store';
import { UsersActions } from './users.actions';
import { initialUsersState, UsersState } from './users.state';

export const usersReducer = createReducer(
  initialUsersState,

  on(UsersActions.loadUsers, (state, { query }) => ({
    ...state,
    loading: true,
    error: null,
    page: query.page ?? state.page,
    pageSize: query.pageSize ?? state.pageSize,
    active: query.active ?? null,
  })),
  on(UsersActions.loadUsersSuccess, (state, { page }) => ({
    ...state,
    loading: false,
    items: page.items,
    total: page.total,
    page: page.page,
    pageSize: page.pageSize,
  })),
  on(UsersActions.loadUsersFailure, (state, { error }) => ({
    ...state,
    loading: false,
    error,
  })),

  on(UsersActions.loadUser, (state) => ({
    ...state,
    selectedLoading: true,
    selectedError: null,
    selected: null,
  })),
  on(UsersActions.loadUserSuccess, (state, { aggregated }) => ({
    ...state,
    selectedLoading: false,
    selected: aggregated,
  })),
  on(UsersActions.loadUserFailure, (state, { error }) => ({
    ...state,
    selectedLoading: false,
    selectedError: error,
  })),
  on(UsersActions.clearSelectedUser, (state) => ({
    ...state,
    selected: null,
    selectedError: null,
  })),

  on(UsersActions.createUser, UsersActions.updateUser, UsersActions.deleteUser, (state) => ({
    ...state,
    saving: true,
    saveError: null,
    actionMessage: null,
  })),
  on(UsersActions.createUserSuccess, (state) => ({
    ...state,
    saving: false,
    actionMessage: 'Usuario creado correctamente.',
  })),
  on(UsersActions.updateUserSuccess, (state, { user }) => ({
    ...state,
    saving: false,
    actionMessage: 'Cambios guardados.',
    items: state.items.map((u) => (u.id === user.id ? { ...u, ...user } : u)),
    selected:
      state.selected && state.selected.user.id === user.id
        ? { ...state.selected, user }
        : state.selected,
  })),
  on(UsersActions.deleteUserSuccess, (state, { id }) => ({
    ...state,
    saving: false,
    actionMessage: 'Usuario desactivado.',
    items: state.items.map((u) => (u.id === id ? { ...u, active: false } : u)),
  })),
  on(
    UsersActions.createUserFailure,
    UsersActions.updateUserFailure,
    UsersActions.deleteUserFailure,
    (state, { error }) => ({
      ...state,
      saving: false,
      saveError: error,
    }),
  ),

  on(UsersActions.clearMessages, (state) => ({
    ...state,
    actionMessage: null,
    saveError: null,
    error: null,
  })),
);
