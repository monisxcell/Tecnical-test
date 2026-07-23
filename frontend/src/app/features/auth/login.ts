import { AsyncPipe } from '@angular/common';
import { Component, OnDestroy, inject, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Store } from '@ngrx/store';
import { Subject, combineLatest, takeUntil } from 'rxjs';
import { Alert } from '../../shared/alert/alert';
import { Spinner } from '../../shared/spinner/spinner';
import { AuthActions } from '../../store/auth/auth.actions';
import {
  selectAuthError,
  selectAuthLoading,
  selectRegisterMessage,
  selectRegistering,
} from '../../store/auth/auth.selectors';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, AsyncPipe, Alert, Spinner],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login implements OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly store = inject(Store);
  private readonly destroy$ = new Subject<void>();

  readonly mode = signal<'login' | 'register'>('login');
  readonly submitted = signal(false);

  readonly loading$ = this.store.select(selectAuthLoading);
  readonly registering$ = this.store.select(selectRegistering);
  readonly error$ = this.store.select(selectAuthError);
  readonly registerMessage$ = this.store.select(selectRegisterMessage);

  readonly busy$ = combineLatest([this.loading$, this.registering$]);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  constructor() {
    // Reset transient auth messages when the form value changes.
    this.form.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.submitted.set(false);
    });
  }

  switchMode(mode: 'login' | 'register'): void {
    this.mode.set(mode);
    this.submitted.set(false);
    this.store.dispatch(AuthActions.clearRegisterMessage());
  }

  hasError(control: 'email' | 'password', error: string): boolean {
    const c = this.form.controls[control];
    return c.hasError(error) && (c.touched || this.submitted());
  }

  submit(): void {
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const credentials = this.form.getRawValue();
    if (this.mode() === 'login') {
      this.store.dispatch(AuthActions.login({ credentials }));
    } else {
      this.store.dispatch(AuthActions.register({ credentials }));
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
