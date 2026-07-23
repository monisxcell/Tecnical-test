import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, map, of, switchMap, tap } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { TokenStorageService } from '../../core/services/token-storage.service';
import { toUserMessage } from '../../core/utils/http-error';
import { authUserFromToken } from '../../core/utils/jwt';
import { AuthActions } from './auth.actions';

/** Restore a persisted session on app start. */
export const restoreSession$ = createEffect(
  (actions$ = inject(Actions), storage = inject(TokenStorageService)) =>
    actions$.pipe(
      ofType(AuthActions.restoreSession),
      map(() => {
        const token = storage.accessToken;
        const user = token ? authUserFromToken(token) : null;
        if (user) {
          return AuthActions.sessionRestored({ user });
        }
        storage.clear();
        return AuthActions.sessionAbsent();
      }),
    ),
  { functional: true },
);

export const login$ = createEffect(
  (actions$ = inject(Actions), auth = inject(AuthService)) =>
    actions$.pipe(
      ofType(AuthActions.login),
      switchMap(({ credentials }) =>
        auth.login(credentials).pipe(
          map((tokens) => {
            const user = authUserFromToken(tokens.accessToken);
            if (!user) {
              return AuthActions.loginFailure({
                error: 'El servidor devolvió un token inválido.',
              });
            }
            return AuthActions.loginSuccess({ tokens, user });
          }),
          catchError((err) =>
            of(AuthActions.loginFailure({ error: toUserMessage(err) })),
          ),
        ),
      ),
    ),
  { functional: true },
);

/** Persist tokens and navigate once login succeeds. */
export const loginSuccess$ = createEffect(
  (
    actions$ = inject(Actions),
    storage = inject(TokenStorageService),
    router = inject(Router),
  ) =>
    actions$.pipe(
      ofType(AuthActions.loginSuccess),
      tap(({ tokens }) => {
        storage.save(tokens);
        router.navigate(['/users']);
      }),
    ),
  { functional: true, dispatch: false },
);

export const register$ = createEffect(
  (actions$ = inject(Actions), auth = inject(AuthService)) =>
    actions$.pipe(
      ofType(AuthActions.register),
      switchMap(({ credentials }) =>
        auth.register(credentials).pipe(
          map(() =>
            AuthActions.registerSuccess({
              message:
                'Registro recibido. Si el correo es válido podrás iniciar sesión.',
            }),
          ),
          catchError((err) =>
            of(AuthActions.registerFailure({ error: toUserMessage(err) })),
          ),
        ),
      ),
    ),
  { functional: true },
);

export const logout$ = createEffect(
  (actions$ = inject(Actions), auth = inject(AuthService), storage = inject(TokenStorageService)) =>
    actions$.pipe(
      ofType(AuthActions.logout),
      switchMap(() =>
        auth.logout(storage.refreshToken).pipe(
          map(() => AuthActions.logoutCompleted()),
          catchError(() => of(AuthActions.logoutCompleted())),
        ),
      ),
    ),
  { functional: true },
);

/** Clear storage and route to login when logout completes. */
export const logoutCompleted$ = createEffect(
  (
    actions$ = inject(Actions),
    storage = inject(TokenStorageService),
    router = inject(Router),
  ) =>
    actions$.pipe(
      ofType(AuthActions.logoutCompleted),
      tap(() => {
        storage.clear();
        router.navigate(['/login']);
      }),
    ),
  { functional: true, dispatch: false },
);
