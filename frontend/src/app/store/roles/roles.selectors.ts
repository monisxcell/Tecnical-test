import { createFeatureSelector, createSelector } from '@ngrx/store';
import { RolesState } from './roles.state';

export const ROLES_FEATURE_KEY = 'roles';

export const selectRolesState = createFeatureSelector<RolesState>(ROLES_FEATURE_KEY);

export const selectAllRoles = createSelector(selectRolesState, (s) => s.roles);
export const selectRolesLoading = createSelector(selectRolesState, (s) => s.loading);
export const selectRolesError = createSelector(selectRolesState, (s) => s.error);

export const selectUserRoles = createSelector(selectRolesState, (s) => s.userRoles);
export const selectUserRolesLoading = createSelector(
  selectRolesState,
  (s) => s.userRolesLoading,
);
export const selectUserRolesError = createSelector(
  selectRolesState,
  (s) => s.userRolesError,
);

/** Catalog roles not yet assigned to the viewed user (assignable options). */
export const selectAssignableRoles = createSelector(
  selectAllRoles,
  selectUserRoles,
  (all, assigned) => {
    const assignedIds = new Set(assigned.map((r) => r.id));
    return all.filter((r) => !assignedIds.has(r.id));
  },
);

export const selectRolesMutating = createSelector(selectRolesState, (s) => s.mutating);
export const selectRolesMutationError = createSelector(
  selectRolesState,
  (s) => s.mutationError,
);
export const selectRolesMessage = createSelector(selectRolesState, (s) => s.message);
