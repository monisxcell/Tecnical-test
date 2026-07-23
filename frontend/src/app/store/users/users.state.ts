import { AggregatedUser, UserProfile } from '../../core/models/user.model';

export interface UsersState {
  items: UserProfile[];
  total: number;
  page: number;
  pageSize: number;
  active: boolean | null;
  loading: boolean;
  error: string | null;

  selected: AggregatedUser | null;
  selectedLoading: boolean;
  selectedError: string | null;

  saving: boolean;
  saveError: string | null;
  actionMessage: string | null;
}

export const initialUsersState: UsersState = {
  items: [],
  total: 0,
  page: 1,
  pageSize: 10,
  active: null,
  loading: false,
  error: null,

  selected: null,
  selectedLoading: false,
  selectedError: null,

  saving: false,
  saveError: null,
  actionMessage: null,
};
