import { AsyncPipe } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Actions, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { Subject, takeUntil } from 'rxjs';
import { Alert } from '../../shared/alert/alert';
import { Spinner } from '../../shared/spinner/spinner';
import { UsersActions } from '../../store/users/users.actions';
import {
  selectSelectedUser,
  selectUsersSaveError,
  selectUsersSaving,
} from '../../store/users/users.selectors';

@Component({
  selector: 'app-user-form',
  standalone: true,
  imports: [ReactiveFormsModule, AsyncPipe, RouterLink, Alert, Spinner],
  templateUrl: './user-form.html',
})
export class UserForm implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly store = inject(Store);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly actions$ = inject(Actions);
  private readonly destroy$ = new Subject<void>();

  readonly editId = signal<string | null>(null);
  readonly submitted = signal(false);

  readonly saving$ = this.store.select(selectUsersSaving);
  readonly saveError$ = this.store.select(selectUsersSaveError);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    active: [true],
  });

  get isEdit(): boolean {
    return this.editId() !== null;
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.editId.set(id);
      // Email is immutable/managed by auth-service; only name+active are editable.
      this.form.controls.email.disable();
      this.store.dispatch(UsersActions.loadUser({ id }));
      this.store
        .select(selectSelectedUser)
        .pipe(takeUntil(this.destroy$))
        .subscribe((aggregated) => {
          if (aggregated && aggregated.user.id === id) {
            this.form.patchValue({
              email: aggregated.user.email,
              name: aggregated.user.name,
              active: aggregated.user.active,
            });
          }
        });
    }

    // Navigate back to the list once a save succeeds.
    this.actions$
      .pipe(
        ofType(UsersActions.createUserSuccess, UsersActions.updateUserSuccess),
        takeUntil(this.destroy$),
      )
      .subscribe(() => this.router.navigate(['/users']));
  }

  hasError(control: 'email' | 'name', error: string): boolean {
    const c = this.form.controls[control];
    return c.hasError(error) && (c.touched || this.submitted());
  }

  submit(): void {
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const id = this.editId();
    if (id) {
      this.store.dispatch(
        UsersActions.updateUser({
          id,
          payload: { name: value.name, active: value.active },
        }),
      );
    } else {
      this.store.dispatch(
        UsersActions.createUser({ payload: { email: value.email, name: value.name } }),
      );
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
