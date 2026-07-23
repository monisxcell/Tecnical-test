import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { Role } from '../../core/models/role.model';

export const RolesActions = createActionGroup({
  source: 'Roles',
  events: {
    'Load Roles': emptyProps(),
    'Load Roles Success': props<{ roles: Role[] }>(),
    'Load Roles Failure': props<{ error: string }>(),

    'Load User Roles': props<{ userId: string }>(),
    'Load User Roles Success': props<{ userId: string; roles: Role[] }>(),
    'Load User Roles Failure': props<{ error: string }>(),

    'Assign Role': props<{ userId: string; roleId: string }>(),
    'Assign Role Success': props<{ userId: string; roleId: string }>(),
    'Assign Role Failure': props<{ error: string }>(),

    'Revoke Role': props<{ userId: string; roleId: string }>(),
    'Revoke Role Success': props<{ userId: string; roleId: string }>(),
    'Revoke Role Failure': props<{ error: string }>(),

    'Clear Messages': emptyProps(),
  },
});
