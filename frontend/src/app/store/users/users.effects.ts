import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, map, mergeMap, of, switchMap } from 'rxjs';
import { UserService } from '../../core/services/user.service';
import { toUserMessage } from '../../core/utils/http-error';
import { UsersActions } from './users.actions';

export const loadUsers$ = createEffect(
  (actions$ = inject(Actions), users = inject(UserService)) =>
    actions$.pipe(
      ofType(UsersActions.loadUsers),
      switchMap(({ query }) =>
        users.list(query).pipe(
          map((page) => UsersActions.loadUsersSuccess({ page })),
          catchError((err) =>
            of(UsersActions.loadUsersFailure({ error: toUserMessage(err) })),
          ),
        ),
      ),
    ),
  { functional: true },
);

export const loadUser$ = createEffect(
  (actions$ = inject(Actions), users = inject(UserService)) =>
    actions$.pipe(
      ofType(UsersActions.loadUser),
      switchMap(({ id }) =>
        users.getAggregated(id).pipe(
          map((aggregated) => UsersActions.loadUserSuccess({ aggregated })),
          catchError((err) =>
            of(UsersActions.loadUserFailure({ error: toUserMessage(err) })),
          ),
        ),
      ),
    ),
  { functional: true },
);

export const createUser$ = createEffect(
  (actions$ = inject(Actions), users = inject(UserService)) =>
    actions$.pipe(
      ofType(UsersActions.createUser),
      mergeMap(({ payload }) =>
        users.create(payload).pipe(
          map((user) => UsersActions.createUserSuccess({ user })),
          catchError((err) =>
            of(UsersActions.createUserFailure({ error: toUserMessage(err) })),
          ),
        ),
      ),
    ),
  { functional: true },
);

export const updateUser$ = createEffect(
  (actions$ = inject(Actions), users = inject(UserService)) =>
    actions$.pipe(
      ofType(UsersActions.updateUser),
      mergeMap(({ id, payload }) =>
        users.update(id, payload).pipe(
          map((user) => UsersActions.updateUserSuccess({ user })),
          catchError((err) =>
            of(UsersActions.updateUserFailure({ error: toUserMessage(err) })),
          ),
        ),
      ),
    ),
  { functional: true },
);

export const deleteUser$ = createEffect(
  (actions$ = inject(Actions), users = inject(UserService)) =>
    actions$.pipe(
      ofType(UsersActions.deleteUser),
      mergeMap(({ id }) =>
        users.remove(id).pipe(
          map(() => UsersActions.deleteUserSuccess({ id })),
          catchError((err) =>
            of(UsersActions.deleteUserFailure({ error: toUserMessage(err) })),
          ),
        ),
      ),
    ),
  { functional: true },
);
