import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { MemoizedSelector } from '@ngrx/store';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { firstValueFrom, isObservable } from 'rxjs';
import { AuthUser } from '../models/auth.model';
import { selectAuthUser } from '../../store/auth/auth.selectors';
import { adminGuard } from './admin.guard';

async function resolve(result: unknown): Promise<boolean | UrlTree> {
  return isObservable(result)
    ? (firstValueFrom(result) as Promise<boolean | UrlTree>)
    : (result as boolean | UrlTree);
}

describe('adminGuard', () => {
  let store: MockStore;
  let userSel: MemoizedSelector<object, AuthUser | null>;
  const createUrlTree = jest.fn((commands: unknown[]) => ({ commands }) as unknown as UrlTree);

  function invoke() {
    return TestBed.runInInjectionContext(() => adminGuard({} as never, {} as never));
  }

  beforeEach(() => {
    createUrlTree.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideMockStore(),
        { provide: Router, useValue: { createUrlTree } },
      ],
    });
    store = TestBed.inject(MockStore);
    userSel = store.overrideSelector(selectAuthUser, null);
  });

  it('allows an admin', async () => {
    userSel.setResult({ id: 'u1', roles: ['admin'], isAdmin: true, expiresAt: null });
    store.refreshState();
    expect(await resolve(invoke())).toBe(true);
  });

  it('redirects a non-admin to their own profile', async () => {
    userSel.setResult({ id: 'u2', roles: ['viewer'], isAdmin: false, expiresAt: null });
    store.refreshState();
    await resolve(invoke());
    expect(createUrlTree).toHaveBeenCalledWith(['/users', 'u2']);
  });

  it('redirects an anonymous visitor to login', async () => {
    userSel.setResult(null);
    store.refreshState();
    await resolve(invoke());
    expect(createUrlTree).toHaveBeenCalledWith(['/login']);
  });
});
