import { AuthUser } from '../../core/models/auth.model';
import { AuthActions } from './auth.actions';
import { authReducer } from './auth.reducer';
import { initialAuthState } from './auth.state';

const adminUser: AuthUser = { id: 'u1', roles: ['admin'], isAdmin: true, expiresAt: null };
const tokens = { accessToken: 'a', refreshToken: 'r', tokenType: 'Bearer', expiresIn: 3600 };

describe('authReducer', () => {
  it('returns the initial state for an unknown action', () => {
    const state = authReducer(undefined, { type: 'unknown' } as never);
    expect(state).toEqual(initialAuthState);
  });

  it('sets loading on login', () => {
    const state = authReducer(initialAuthState, AuthActions.login({ credentials: { email: 'a@b.c', password: 'x' } }));
    expect(state.loading).toBe(true);
    expect(state.error).toBeNull();
  });

  it('stores the user on login success and clears loading', () => {
    const loading = authReducer(initialAuthState, AuthActions.login({ credentials: { email: 'a@b.c', password: 'x' } }));
    const state = authReducer(loading, AuthActions.loginSuccess({ tokens, user: adminUser }));
    expect(state.user).toEqual(adminUser);
    expect(state.loading).toBe(false);
    expect(state.initialized).toBe(true);
  });

  it('captures the error message on login failure', () => {
    const state = authReducer(initialAuthState, AuthActions.loginFailure({ error: 'bad creds' }));
    expect(state.error).toBe('bad creds');
    expect(state.loading).toBe(false);
  });

  it('restores a session', () => {
    const state = authReducer(initialAuthState, AuthActions.sessionRestored({ user: adminUser }));
    expect(state.user).toEqual(adminUser);
    expect(state.initialized).toBe(true);
  });

  it('marks session absent as initialized without a user', () => {
    const state = authReducer(initialAuthState, AuthActions.sessionAbsent());
    expect(state.user).toBeNull();
    expect(state.initialized).toBe(true);
  });

  it('updates the user on session refresh', () => {
    const seeded = authReducer(initialAuthState, AuthActions.sessionRestored({ user: adminUser }));
    const refreshed: AuthUser = { ...adminUser, roles: ['admin', 'editor'] };
    const state = authReducer(seeded, AuthActions.sessionRefreshed({ user: refreshed }));
    expect(state.user?.roles).toEqual(['admin', 'editor']);
  });

  it('clears the session on logout completed', () => {
    const seeded = authReducer(initialAuthState, AuthActions.loginSuccess({ tokens, user: adminUser }));
    const state = authReducer(seeded, AuthActions.logoutCompleted());
    expect(state.user).toBeNull();
    expect(state.initialized).toBe(true);
  });

  it('stores the register confirmation message', () => {
    const state = authReducer(initialAuthState, AuthActions.registerSuccess({ message: 'ok' }));
    expect(state.registerMessage).toBe('ok');
    expect(state.registering).toBe(false);
  });
});
