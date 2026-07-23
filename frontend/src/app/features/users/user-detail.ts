import { AsyncPipe, DatePipe } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Actions, ofType } from '@ngrx/effects';
import { concatLatestFrom } from '@ngrx/operators';
import { Store } from '@ngrx/store';
import { Subject, map, takeUntil } from 'rxjs';
import { Alert } from '../../shared/alert/alert';
import { Spinner } from '../../shared/spinner/spinner';
import { selectIsAdmin } from '../../store/auth/auth.selectors';
import { RolesActions } from '../../store/roles/roles.actions';
import {
  selectAssignableRoles,
  selectRolesMessage,
  selectRolesMutating,
  selectRolesMutationError,
  selectUserRoles,
  selectUserRolesError,
  selectUserRolesLoading,
} from '../../store/roles/roles.selectors';
import { UsersActions } from '../../store/users/users.actions';
import {
  selectSelectedError,
  selectSelectedLoading,
  selectSelectedUser,
} from '../../store/users/users.selectors';

@Component({
  selector: 'app-user-detail',
  standalone: true,
  imports: [AsyncPipe, DatePipe, RouterLink, ReactiveFormsModule, Alert, Spinner],
  templateUrl: './user-detail.html',
})
export class UserDetail implements OnInit, OnDestroy {
  private readonly store = inject(Store);
  private readonly route = inject(ActivatedRoute);
  private readonly actions$ = inject(Actions);
  private readonly destroy$ = new Subject<void>();

  readonly userId = signal<string>('');

  readonly user$ = this.store.select(selectSelectedUser);
  readonly loading$ = this.store.select(selectSelectedLoading);
  readonly error$ = this.store.select(selectSelectedError);
  readonly isAdmin$ = this.store.select(selectIsAdmin);

  readonly userRoles$ = this.store.select(selectUserRoles);
  readonly userRolesLoading$ = this.store.select(selectUserRolesLoading);
  readonly userRolesError$ = this.store.select(selectUserRolesError);
  readonly assignableRoles$ = this.store.select(selectAssignableRoles);
  readonly mutating$ = this.store.select(selectRolesMutating);
  readonly mutationError$ = this.store.select(selectRolesMutationError);
  readonly roleMessage$ = this.store.select(selectRolesMessage);

  readonly roleToAssign = new FormControl<string>('', { nonNullable: true });

  ngOnInit(): void {
    // Single flattened flow: for each route id, load the profile and — only for
    // admins — the role catalog + the user's roles. No nested subscriptions.
    this.route.paramMap
      .pipe(
        map((params) => params.get('id') ?? ''),
        concatLatestFrom(() => this.store.select(selectIsAdmin)),
        takeUntil(this.destroy$),
      )
      .subscribe(([id, isAdmin]) => {
        this.userId.set(id);
        this.store.dispatch(UsersActions.loadUser({ id }));
        if (isAdmin) {
          this.store.dispatch(RolesActions.loadRoles());
          this.store.dispatch(RolesActions.loadUserRoles({ userId: id }));
        }
      });

    // Clear the selector once the assignment actually succeeds (not optimistic).
    this.actions$
      .pipe(ofType(RolesActions.assignRoleSuccess), takeUntil(this.destroy$))
      .subscribe(() => this.roleToAssign.setValue(''));
  }

  assign(): void {
    const roleId = this.roleToAssign.value;
    if (roleId) {
      this.store.dispatch(RolesActions.assignRole({ userId: this.userId(), roleId }));
    }
  }

  revoke(roleId: string): void {
    this.store.dispatch(RolesActions.revokeRole({ userId: this.userId(), roleId }));
  }

  ngOnDestroy(): void {
    this.store.dispatch(UsersActions.clearSelectedUser());
    this.destroy$.next();
    this.destroy$.complete();
  }
}
