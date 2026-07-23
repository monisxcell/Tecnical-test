import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, map, mergeMap, of, switchMap } from 'rxjs';
import { RoleService } from '../../core/services/role.service';
import { toUserMessage } from '../../core/utils/http-error';
import { RolesActions } from './roles.actions';

export const loadRoles$ = createEffect(
  (actions$ = inject(Actions), roles = inject(RoleService)) =>
    actions$.pipe(
      ofType(RolesActions.loadRoles),
      switchMap(() =>
        roles.listRoles().pipe(
          map((page) => RolesActions.loadRolesSuccess({ roles: page.items })),
          catchError((err) =>
            of(RolesActions.loadRolesFailure({ error: toUserMessage(err) })),
          ),
        ),
      ),
    ),
  { functional: true },
);

export const loadUserRoles$ = createEffect(
  (actions$ = inject(Actions), roles = inject(RoleService)) =>
    actions$.pipe(
      ofType(RolesActions.loadUserRoles),
      switchMap(({ userId }) =>
        roles.listUserRoles(userId).pipe(
          map((res) =>
            RolesActions.loadUserRolesSuccess({ userId, roles: res.roles }),
          ),
          catchError((err) =>
            of(RolesActions.loadUserRolesFailure({ error: toUserMessage(err) })),
          ),
        ),
      ),
    ),
  { functional: true },
);

export const assignRole$ = createEffect(
  (actions$ = inject(Actions), roles = inject(RoleService)) =>
    actions$.pipe(
      ofType(RolesActions.assignRole),
      mergeMap(({ userId, roleId }) =>
        roles.assign(userId, roleId).pipe(
          map(() => RolesActions.assignRoleSuccess({ userId, roleId })),
          catchError((err) =>
            of(RolesActions.assignRoleFailure({ error: toUserMessage(err) })),
          ),
        ),
      ),
    ),
  { functional: true },
);

export const revokeRole$ = createEffect(
  (actions$ = inject(Actions), roles = inject(RoleService)) =>
    actions$.pipe(
      ofType(RolesActions.revokeRole),
      mergeMap(({ userId, roleId }) =>
        roles.revoke(userId, roleId).pipe(
          map(() => RolesActions.revokeRoleSuccess({ userId, roleId })),
          catchError((err) =>
            of(RolesActions.revokeRoleFailure({ error: toUserMessage(err) })),
          ),
        ),
      ),
    ),
  { functional: true },
);

/** After an assign/revoke succeeds, refresh the user's role list. */
export const refreshUserRolesAfterMutation$ = createEffect(
  (actions$ = inject(Actions)) =>
    actions$.pipe(
      ofType(RolesActions.assignRoleSuccess, RolesActions.revokeRoleSuccess),
      map(({ userId }) => RolesActions.loadUserRoles({ userId })),
    ),
  { functional: true },
);
