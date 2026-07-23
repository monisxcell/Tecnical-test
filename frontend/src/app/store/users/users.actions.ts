import { createActionGroup, emptyProps, props } from '@ngrx/store';
import {
  AggregatedUser,
  CreateUserRequest,
  ListUsersQuery,
  PagedUsers,
  UpdateUserRequest,
  UserProfile,
} from '../../core/models/user.model';

export const UsersActions = createActionGroup({
  source: 'Users',
  events: {
    'Load Users': props<{ query: ListUsersQuery }>(),
    'Load Users Success': props<{ page: PagedUsers }>(),
    'Load Users Failure': props<{ error: string }>(),

    'Load User': props<{ id: string }>(),
    'Load User Success': props<{ aggregated: AggregatedUser }>(),
    'Load User Failure': props<{ error: string }>(),
    'Clear Selected User': emptyProps(),

    'Create User': props<{ payload: CreateUserRequest }>(),
    'Create User Success': props<{ user: UserProfile }>(),
    'Create User Failure': props<{ error: string }>(),

    'Update User': props<{ id: string; payload: UpdateUserRequest }>(),
    'Update User Success': props<{ user: UserProfile }>(),
    'Update User Failure': props<{ error: string }>(),

    'Delete User': props<{ id: string }>(),
    'Delete User Success': props<{ id: string }>(),
    'Delete User Failure': props<{ error: string }>(),

    'Clear Messages': emptyProps(),
  },
});
