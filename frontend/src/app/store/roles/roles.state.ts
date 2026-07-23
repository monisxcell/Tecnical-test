import { Role } from '../../core/models/role.model';

export interface RolesState {
  roles: Role[];
  loading: boolean;
  error: string | null;

  /** Roles assigned to the user currently being viewed/edited. */
  userId: string | null;
  userRoles: Role[];
  userRolesLoading: boolean;
  userRolesError: string | null;

  mutating: boolean;
  mutationError: string | null;
  message: string | null;
}

export const initialRolesState: RolesState = {
  roles: [],
  loading: false,
  error: null,

  userId: null,
  userRoles: [],
  userRolesLoading: false,
  userRolesError: null,

  mutating: false,
  mutationError: null,
  message: null,
};
