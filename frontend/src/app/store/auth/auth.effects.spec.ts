import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, firstValueFrom, of, throwError } from 'rxjs';
import { toArray } from 'rxjs/operators';
import { AuthService } from '../../core/services/auth.service';
import { TokenPair } from '../../core/models/auth.model';
import { TokenStorageService } from '../../core/services/token-storage.service';
import { AuthActions } from './auth.actions';
import {
  login$,
  loginSuccess$,
  logout$,
  logoutCompleted$,
  register$,
  restoreSession$,
} from './auth.effects';

function base64url(value: string): string {
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function makeToken(payload: Record<string, unknown>): string {
  return `${base64url('{"alg":"HS256"}')}.${base64url(JSON.stringify(payload))}.sig`;
}

const future = Math.floor(Date.now() / 1000) + 3600;
const validToken = makeToken({ sub: 'u1', roles: ['admin'], type: 'access', exp: future });
const tokens: TokenPair = {
  accessToken: validToken,
  refreshToken: 'r',
  tokenType: 'Bearer',
  expiresIn: 3600,
};

/** Invokes a functional effect directly with mocked dependencies. */
function run(effect: unknown, action: unknown, ...deps: unknown[]): Promise<unknown[]> {
  const fn = effect as (a$: Observable<unknown>, ...d: unknown[]) => Observable<unknown>;
  return firstValueFrom(fn(of(action), ...deps).pipe(toArray()));
}

describe('auth effects', () => {
  it('login$ emits loginSuccess with a decoded user on success', async () => {
    const auth = { login: () => of(tokens) } as unknown as AuthService;
    const out = await run(
      login$,
      AuthActions.login({ credentials: { email: 'a@b.c', password: 'secret12' } }),
      auth,
    );
    const action = out[0] as ReturnType<typeof AuthActions.loginSuccess>;
    expect(action.type).toBe(AuthActions.loginSuccess.type);
    expect(action.user.id).toBe('u1');
    expect(action.user.isAdmin).toBe(true);
  });

  it('login$ emits loginFailure with a friendly message on 401', async () => {
    const auth = {
      login: () => throwError(() => new HttpErrorResponse({ status: 401 })),
    } as unknown as AuthService;
    const out = await run(
      login$,
      AuthActions.login({ credentials: { email: 'a@b.c', password: 'secret12' } }),
      auth,
    );
    const action = out[0] as ReturnType<typeof AuthActions.loginFailure>;
    expect(action.type).toBe(AuthActions.loginFailure.type);
    expect(action.error).toContain('Credenciales');
  });

  it('restoreSession$ restores a session from a valid stored token', async () => {
    const storage = { accessToken: validToken, clear: jest.fn() } as unknown as TokenStorageService;
    const out = await run(restoreSession$, AuthActions.restoreSession(), storage);
    expect((out[0] as { type: string }).type).toBe(AuthActions.sessionRestored.type);
  });

  it('restoreSession$ reports session absent and clears storage without a token', async () => {
    const clear = jest.fn();
    const storage = { accessToken: null, clear } as unknown as TokenStorageService;
    const out = await run(restoreSession$, AuthActions.restoreSession(), storage);
    expect((out[0] as { type: string }).type).toBe(AuthActions.sessionAbsent.type);
    expect(clear).toHaveBeenCalled();
  });

  it('login$ fails when the server returns an undecodable token', async () => {
    const auth = {
      login: () =>
        of({ accessToken: 'garbage', refreshToken: 'r', tokenType: 'Bearer', expiresIn: 1 }),
    } as unknown as AuthService;
    const out = await run(
      login$,
      AuthActions.login({ credentials: { email: 'a@b.c', password: 'secret12' } }),
      auth,
    );
    const action = out[0] as ReturnType<typeof AuthActions.loginFailure>;
    expect(action.type).toBe(AuthActions.loginFailure.type);
    expect(action.error).toContain('token');
  });

  it('register$ emits registerSuccess on success', async () => {
    const auth = { register: () => of({ status: 'accepted' }) } as unknown as AuthService;
    const out = await run(
      register$,
      AuthActions.register({ credentials: { email: 'a@b.c', password: 'secret12' } }),
      auth,
    );
    expect((out[0] as { type: string }).type).toBe(AuthActions.registerSuccess.type);
  });

  it('register$ emits registerFailure on error', async () => {
    const auth = {
      register: () => throwError(() => new HttpErrorResponse({ status: 429 })),
    } as unknown as AuthService;
    const out = await run(
      register$,
      AuthActions.register({ credentials: { email: 'a@b.c', password: 'secret12' } }),
      auth,
    );
    expect((out[0] as { type: string }).type).toBe(AuthActions.registerFailure.type);
  });

  it('logout$ completes even when the server call fails', async () => {
    const auth = {
      logout: () => throwError(() => new HttpErrorResponse({ status: 500 })),
    } as unknown as AuthService;
    const storage = { refreshToken: 'r' } as unknown as TokenStorageService;
    const out = await run(logout$, AuthActions.logout(), auth, storage);
    expect((out[0] as { type: string }).type).toBe(AuthActions.logoutCompleted.type);
  });

  it('logout$ completes on a successful server call', async () => {
    const auth = { logout: () => of(void 0) } as unknown as AuthService;
    const storage = { refreshToken: 'r' } as unknown as TokenStorageService;
    const out = await run(logout$, AuthActions.logout(), auth, storage);
    expect((out[0] as { type: string }).type).toBe(AuthActions.logoutCompleted.type);
  });

  it('logoutCompleted$ clears storage and navigates to /login', async () => {
    const clear = jest.fn();
    const navigate = jest.fn();
    const storage = { clear } as unknown as TokenStorageService;
    const router = { navigate } as unknown as Router;
    await run(logoutCompleted$, AuthActions.logoutCompleted(), storage, router);
    expect(clear).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  it('loginSuccess$ persists tokens and navigates to /users', async () => {
    const save = jest.fn();
    const navigate = jest.fn();
    const storage = { save } as unknown as TokenStorageService;
    const router = { navigate } as unknown as Router;
    await run(
      loginSuccess$,
      AuthActions.loginSuccess({
        tokens,
        user: { id: 'u1', roles: ['admin'], isAdmin: true, expiresAt: null },
      }),
      storage,
      router,
    );
    expect(save).toHaveBeenCalledWith(tokens);
    expect(navigate).toHaveBeenCalledWith(['/users']);
  });
});
