import { AuthUser } from '../../core/models/auth.model';
import {
  selectAuthError,
  selectAuthInitialized,
  selectAuthLoading,
  selectCurrentUserId,
  selectIsAdmin,
  selectIsAuthenticated,
  selectRegisterMessage,
  selectRegistering,
} from './auth.selectors';
import { AuthState } from './auth.state';

function stateWith(user: AuthUser | null, partial: Partial<AuthState> = {}): { auth: AuthState } {
  return {
    auth: {
      user,
      loading: false,
      error: null,
      registering: false,
      registerMessage: null,
      initialized: true,
      ...partial,
    },
  };
}

describe('auth selectors', () => {
  it('reports authenticated when a user is present', () => {
    const admin: AuthUser = { id: 'u1', roles: ['admin'], isAdmin: true, expiresAt: null };
    const s = stateWith(admin);
    expect(selectIsAuthenticated(s)).toBe(true);
    expect(selectIsAdmin(s)).toBe(true);
    expect(selectCurrentUserId(s)).toBe('u1');
  });

  it('reports anonymous when there is no user', () => {
    const s = stateWith(null);
    expect(selectIsAuthenticated(s)).toBe(false);
    expect(selectIsAdmin(s)).toBe(false);
    expect(selectCurrentUserId(s)).toBeNull();
  });

  it('reports a non-admin authenticated user', () => {
    const viewer: AuthUser = { id: 'u2', roles: ['viewer'], isAdmin: false, expiresAt: null };
    const s = stateWith(viewer);
    expect(selectIsAuthenticated(s)).toBe(true);
    expect(selectIsAdmin(s)).toBe(false);
  });

  it('exposes loading / error / initialized / register flags', () => {
    const s = stateWith(null, {
      loading: true,
      error: 'boom',
      initialized: true,
      registering: true,
      registerMessage: 'sent',
    });
    expect(selectAuthLoading(s)).toBe(true);
    expect(selectAuthError(s)).toBe('boom');
    expect(selectAuthInitialized(s)).toBe(true);
    expect(selectRegistering(s)).toBe(true);
    expect(selectRegisterMessage(s)).toBe('sent');
  });
});
