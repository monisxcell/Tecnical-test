import { AsyncPipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { Alert } from '../../shared/alert/alert';
import { UsersActions } from '../../store/users/users.actions';
import {
  selectTotalPages,
  selectUsers,
  selectUsersActionMessage,
  selectUsersError,
  selectUsersLoading,
  selectUsersPage,
  selectUsersSaveError,
} from '../../store/users/users.selectors';

@Component({
  selector: 'app-user-list',
  standalone: true,
  imports: [AsyncPipe, RouterLink, Alert],
  templateUrl: './user-list.html',
})
export class UserList implements OnInit {
  private readonly store = inject(Store);

  readonly users$ = this.store.select(selectUsers);
  readonly loading$ = this.store.select(selectUsersLoading);
  readonly error$ = this.store.select(selectUsersError);
  readonly saveError$ = this.store.select(selectUsersSaveError);
  readonly message$ = this.store.select(selectUsersActionMessage);
  readonly page$ = this.store.select(selectUsersPage);
  readonly totalPages$ = this.store.select(selectTotalPages);

  readonly pageSize = 10;

  ngOnInit(): void {
    this.load(1);
  }

  load(page: number): void {
    this.store.dispatch(
      UsersActions.loadUsers({ query: { page, pageSize: this.pageSize } }),
    );
  }

  changePage(current: number, delta: number, totalPages: number): void {
    const next = current + delta;
    if (next >= 1 && next <= totalPages) {
      this.load(next);
    }
  }

  remove(id: string, name: string): void {
    if (confirm(`¿Desactivar al usuario "${name}"?`)) {
      this.store.dispatch(UsersActions.deleteUser({ id }));
    }
  }
}
