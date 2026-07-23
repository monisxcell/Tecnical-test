import { ActionReducerMap } from '@ngrx/store';
import { authReducer } from './auth/auth.reducer';
import { AUTH_FEATURE_KEY } from './auth/auth.selectors';
import { AuthState } from './auth/auth.state';
import { rolesReducer } from './roles/roles.reducer';
import { ROLES_FEATURE_KEY } from './roles/roles.selectors';
import { RolesState } from './roles/roles.state';
import { usersReducer } from './users/users.reducer';
import { USERS_FEATURE_KEY } from './users/users.selectors';
import { UsersState } from './users/users.state';

export interface AppState {
  [AUTH_FEATURE_KEY]: AuthState;
  [USERS_FEATURE_KEY]: UsersState;
  [ROLES_FEATURE_KEY]: RolesState;
}

export const rootReducers: ActionReducerMap<AppState> = {
  [AUTH_FEATURE_KEY]: authReducer,
  [USERS_FEATURE_KEY]: usersReducer,
  [ROLES_FEATURE_KEY]: rolesReducer,
};

import * as authEffects from './auth/auth.effects';
import * as rolesEffects from './roles/roles.effects';
import * as usersEffects from './users/users.effects';

export const rootEffects = [authEffects, usersEffects, rolesEffects];
