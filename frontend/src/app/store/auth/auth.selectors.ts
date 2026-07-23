import { createFeatureSelector, createSelector } from '@ngrx/store';
import { AuthState } from './auth.state';

export const AUTH_FEATURE_KEY = 'auth';

export const selectAuthState = createFeatureSelector<AuthState>(AUTH_FEATURE_KEY);

export const selectAuthUser = createSelector(selectAuthState, (s) => s.user);

export const selectIsAuthenticated = createSelector(
  selectAuthUser,
  (user) => user !== null,
);

export const selectIsAdmin = createSelector(
  selectAuthUser,
  (user) => user?.isAdmin ?? false,
);

export const selectCurrentUserId = createSelector(
  selectAuthUser,
  (user) => user?.id ?? null,
);

export const selectAuthLoading = createSelector(selectAuthState, (s) => s.loading);
export const selectAuthError = createSelector(selectAuthState, (s) => s.error);
export const selectAuthInitialized = createSelector(
  selectAuthState,
  (s) => s.initialized,
);
export const selectRegistering = createSelector(
  selectAuthState,
  (s) => s.registering,
);
export const selectRegisterMessage = createSelector(
  selectAuthState,
  (s) => s.registerMessage,
);
