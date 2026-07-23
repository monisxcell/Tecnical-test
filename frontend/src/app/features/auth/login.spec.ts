import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { AuthActions } from '../../store/auth/auth.actions';
import {
  selectAuthError,
  selectAuthLoading,
  selectRegisterMessage,
  selectRegistering,
} from '../../store/auth/auth.selectors';
import { Login } from './login';

describe('Login', () => {
  let fixture: ComponentFixture<Login>;
  let component: Login;
  let store: MockStore;
  let dispatch: jest.SpyInstance;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [provideMockStore()],
    }).compileComponents();

    store = TestBed.inject(MockStore);
    store.overrideSelector(selectAuthLoading, false);
    store.overrideSelector(selectRegistering, false);
    store.overrideSelector(selectAuthError, null);
    store.overrideSelector(selectRegisterMessage, null);

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    dispatch = jest.spyOn(store, 'dispatch');
    fixture.detectChanges();
  });

  it('starts in login mode with an invalid form', () => {
    expect(component.mode()).toBe('login');
    expect(component.form.invalid).toBe(true);
  });

  it('does not dispatch when submitting an invalid form', () => {
    component.submit();
    expect(dispatch).not.toHaveBeenCalled();
    expect(component.submitted()).toBe(true);
  });

  it('flags email + password validation errors after submit', () => {
    component.form.setValue({ email: 'not-email', password: '123' });
    component.submit();
    expect(component.hasError('email', 'email')).toBe(true);
    expect(component.hasError('password', 'minlength')).toBe(true);
  });

  it('dispatches login with valid credentials', () => {
    component.form.setValue({ email: 'a@b.c', password: 'secret12' });
    component.submit();
    expect(dispatch).toHaveBeenCalledWith(
      AuthActions.login({ credentials: { email: 'a@b.c', password: 'secret12' } }),
    );
  });

  it('dispatches register when in register mode', () => {
    component.switchMode('register');
    expect(dispatch).toHaveBeenCalledWith(AuthActions.clearRegisterMessage());
    component.form.setValue({ email: 'a@b.c', password: 'secret12' });
    component.submit();
    expect(dispatch).toHaveBeenCalledWith(
      AuthActions.register({ credentials: { email: 'a@b.c', password: 'secret12' } }),
    );
  });

  it('renders the error banner from the store', () => {
    store.overrideSelector(selectAuthError, 'Credenciales inválidas.');
    store.refreshState();
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Credenciales inválidas.');
  });
});
