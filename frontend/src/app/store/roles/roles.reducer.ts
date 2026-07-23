import { createReducer, on } from '@ngrx/store';
import { RolesActions } from './roles.actions';
import { initialRolesState, RolesState } from './roles.state';

export const rolesReducer = createReducer(
  initialRolesState,

  on(RolesActions.loadRoles, (state) => ({ ...state, loading: true, error: null })),
  on(RolesActions.loadRolesSuccess, (state, { roles }) => ({
    ...state,
    loading: false,
    roles,
  })),
  on(RolesActions.loadRolesFailure, (state, { error }) => ({
    ...state,
    loading: false,
    error,
  })),

  on(RolesActions.loadUserRoles, (state, { userId }) => ({
    ...state,
    userId,
    userRolesLoading: true,
    userRolesError: null,
  })),
  on(RolesActions.loadUserRolesSuccess, (state, { userId, roles }) => ({
    ...state,
    userId,
    userRoles: roles,
    userRolesLoading: false,
  })),
  on(RolesActions.loadUserRolesFailure, (state, { error }) => ({
    ...state,
    userRolesLoading: false,
    userRolesError: error,
  })),

  on(RolesActions.assignRole, RolesActions.revokeRole, (state) => ({
    ...state,
    mutating: true,
    mutationError: null,
    message: null,
  })),
  on(RolesActions.assignRoleSuccess, (state) => ({
    ...state,
    mutating: false,
    message: 'Rol asignado.',
  })),
  on(RolesActions.revokeRoleSuccess, (state) => ({
    ...state,
    mutating: false,
    message: 'Rol revocado.',
  })),
  on(
    RolesActions.assignRoleFailure,
    RolesActions.revokeRoleFailure,
    (state, { error }) => ({ ...state, mutating: false, mutationError: error }),
  ),

  on(RolesActions.clearMessages, (state) => ({
    ...state,
    message: null,
    mutationError: null,
  })),
);
