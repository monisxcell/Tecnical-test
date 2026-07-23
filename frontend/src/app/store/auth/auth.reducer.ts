import { createReducer, on } from '@ngrx/store';
import { AuthActions } from './auth.actions';
import { AuthState, initialAuthState } from './auth.state';

export const authReducer = createReducer(
  initialAuthState,

  on(AuthActions.sessionRestored, (state, { user }) => ({
    ...state,
    user,
    initialized: true,
  })),
  on(AuthActions.sessionAbsent, (state) => ({
    ...state,
    user: null,
    initialized: true,
  })),

  on(AuthActions.login, (state) => ({
    ...state,
    loading: true,
    error: null,
  })),
  on(AuthActions.loginSuccess, (state, { user }) => ({
    ...state,
    user,
    loading: false,
    error: null,
    initialized: true,
  })),
  on(AuthActions.loginFailure, (state, { error }) => ({
    ...state,
    loading: false,
    error,
  })),

  on(AuthActions.register, (state) => ({
    ...state,
    registering: true,
    error: null,
    registerMessage: null,
  })),
  on(AuthActions.registerSuccess, (state, { message }) => ({
    ...state,
    registering: false,
    registerMessage: message,
  })),
  on(AuthActions.registerFailure, (state, { error }) => ({
    ...state,
    registering: false,
    error,
  })),
  on(AuthActions.clearRegisterMessage, (state) => ({
    ...state,
    registerMessage: null,
    error: null,
  })),

  on(AuthActions.sessionRefreshed, (state, { user }) => ({
    ...state,
    user,
  })),

  on(AuthActions.logoutCompleted, (state) => ({
    ...initialAuthState,
    initialized: true,
  })),
);
