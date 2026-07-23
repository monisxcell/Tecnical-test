import { AuthUser } from '../../core/models/auth.model';

export interface AuthState {
  user: AuthUser | null;
  loading: boolean;
  error: string | null;
  registering: boolean;
  registerMessage: string | null;
  /** True once the session has been restored (or shown absent) from storage. */
  initialized: boolean;
}

export const initialAuthState: AuthState = {
  user: null,
  loading: false,
  error: null,
  registering: false,
  registerMessage: null,
  initialized: false,
};
