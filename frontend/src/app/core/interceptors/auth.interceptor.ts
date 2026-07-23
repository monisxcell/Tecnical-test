import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { Observable, Subject, catchError, switchMap, take, throwError } from 'rxjs';
import { AuthActions } from '../../store/auth/auth.actions';
import { AuthService } from '../services/auth.service';
import { TokenStorageService } from '../services/token-storage.service';
import { authUserFromToken } from '../utils/jwt';

/** Routes that must never carry a bearer token nor trigger a refresh retry. */
function isAuthEndpoint(url: string): boolean {
  return (
    url.includes('/api/auth/login') ||
    url.includes('/api/auth/register') ||
    url.includes('/api/auth/refresh')
  );
}

// Shared refresh coordination so concurrent 401s trigger a single refresh call.
// A fresh gate Subject is created per refresh cycle: it emits the new token to
// every waiting request on success, or ERRORS on failure so no request is left
// hanging (the original bug) — all pending requests then error and logout runs.
let refreshing = false;
let refreshGate$: Subject<string> | null = null;

function addToken(req: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}

/** Attaches the JWT and, on a 401 for a protected call, tries a single refresh
 *  before replaying the request; if refresh fails it forces a logout. */
export const authInterceptor: HttpInterceptorFn = (
  req,
  next,
): Observable<HttpEvent<unknown>> => {
  const storage = inject(TokenStorageService);
  const auth = inject(AuthService);
  const store = inject(Store);

  const access = storage.accessToken;
  const authed = access && !isAuthEndpoint(req.url) ? addToken(req, access) : req;

  return next(authed).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        !isAuthEndpoint(req.url) &&
        storage.refreshToken
      ) {
        return handle401(req, next, storage, auth, store);
      }
      return throwError(() => error);
    }),
  );
};

function handle401(
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
  storage: TokenStorageService,
  auth: AuthService,
  store: Store,
): Observable<HttpEvent<unknown>> {
  if (refreshing && refreshGate$) {
    // A refresh is already in flight: wait for its outcome. On success replay
    // with the new token; on failure the gate errors and this request errors
    // too (instead of hanging forever), participating in the logout.
    return refreshGate$.pipe(
      take(1),
      switchMap((token) => next(addToken(req, token))),
    );
  }

  refreshing = true;
  const gate$ = new Subject<string>();
  refreshGate$ = gate$;
  const refreshToken = storage.refreshToken as string;

  return auth.refresh(refreshToken).pipe(
    switchMap((tokens) => {
      storage.save(tokens);
      refreshing = false;
      refreshGate$ = null;
      const user = authUserFromToken(tokens.accessToken);
      if (user) {
        store.dispatch(AuthActions.sessionRefreshed({ user }));
      }
      // Release every waiting request with the new token.
      gate$.next(tokens.accessToken);
      gate$.complete();
      return next(addToken(req, tokens.accessToken));
    }),
    catchError((err) => {
      refreshing = false;
      refreshGate$ = null;
      store.dispatch(AuthActions.logout());
      // Propagate the failure to every waiting request so none hangs.
      gate$.error(err);
      return throwError(() => err);
    }),
  );
}
