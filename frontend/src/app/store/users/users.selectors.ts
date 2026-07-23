import { createFeatureSelector, createSelector } from '@ngrx/store';
import { UsersState } from './users.state';

export const USERS_FEATURE_KEY = 'users';

export const selectUsersState = createFeatureSelector<UsersState>(USERS_FEATURE_KEY);

export const selectUsers = createSelector(selectUsersState, (s) => s.items);
export const selectUsersLoading = createSelector(selectUsersState, (s) => s.loading);
export const selectUsersError = createSelector(selectUsersState, (s) => s.error);
export const selectUsersTotal = createSelector(selectUsersState, (s) => s.total);
export const selectUsersPage = createSelector(selectUsersState, (s) => s.page);
export const selectUsersPageSize = createSelector(selectUsersState, (s) => s.pageSize);

export const selectTotalPages = createSelector(
  selectUsersTotal,
  selectUsersPageSize,
  (total, pageSize) => (pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1),
);

export const selectSelectedUser = createSelector(selectUsersState, (s) => s.selected);
export const selectSelectedLoading = createSelector(
  selectUsersState,
  (s) => s.selectedLoading,
);
export const selectSelectedError = createSelector(
  selectUsersState,
  (s) => s.selectedError,
);

export const selectUsersSaving = createSelector(selectUsersState, (s) => s.saving);
export const selectUsersSaveError = createSelector(selectUsersState, (s) => s.saveError);
export const selectUsersActionMessage = createSelector(
  selectUsersState,
  (s) => s.actionMessage,
);
