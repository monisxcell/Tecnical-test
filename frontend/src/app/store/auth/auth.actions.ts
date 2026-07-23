import { createActionGroup, emptyProps, props } from '@ngrx/store';
import {
  AuthUser,
  LoginCredentials,
  RegisterCredentials,
  TokenPair,
} from '../../core/models/auth.model';

export const AuthActions = createActionGroup({
  source: 'Auth',
  events: {
    // Session bootstrap on app start.
    'Restore Session': emptyProps(),
    'Session Restored': props<{ user: AuthUser }>(),
    'Session Absent': emptyProps(),

    // Login.
    Login: props<{ credentials: LoginCredentials }>(),
    'Login Success': props<{ tokens: TokenPair; user: AuthUser }>(),
    'Login Failure': props<{ error: string }>(),

    // Register.
    Register: props<{ credentials: RegisterCredentials }>(),
    'Register Success': props<{ message: string }>(),
    'Register Failure': props<{ error: string }>(),
    'Clear Register Message': emptyProps(),

    // Token refresh (driven by the interceptor).
    'Session Refreshed': props<{ user: AuthUser }>(),

    // Logout.
    Logout: emptyProps(),
    'Logout Completed': emptyProps(),
  },
});
