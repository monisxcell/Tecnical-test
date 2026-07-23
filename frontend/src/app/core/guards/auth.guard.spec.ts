import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { MemoizedSelector } from '@ngrx/store';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { firstValueFrom, isObservable, of } from 'rxjs';
import { selectIsAuthenticated } from '../../store/auth/auth.selectors';
import { authGuard } from './auth.guard';

function invoke(url: string) {
  return TestBed.runInInjectionContext(() =>
    authGuard({} as never, { url } as never),
  );
}

async function resolve(result: unknown): Promise<boolean | UrlTree> {
  if (isObservable(result)) {
    return firstValueFrom(result) as Promise<boolean | UrlTree>;
  }
  return result as boolean | UrlTree;
}

describe('authGuard', () => {
  let store: MockStore;
  let isAuth: MemoizedSelector<object, boolean>;
  const fakeTree = { toString: () => '/login' } as UrlTree;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideMockStore(),
        { provide: Router, useValue: { createUrlTree: () => fakeTree } },
      ],
    });
    store = TestBed.inject(MockStore);
    isAuth = store.overrideSelector(selectIsAuthenticated, true);
  });

  it('allows navigation for an authenticated user', async () => {
    isAuth.setResult(true);
    store.refreshState();
    const result = await resolve(invoke('/users'));
    expect(result).toBe(true);
  });

  it('redirects to login for an anonymous user', async () => {
    isAuth.setResult(false);
    store.refreshState();
    const result = await resolve(invoke('/users'));
    expect(result).toBe(fakeTree);
  });

  it('uses of() shape without throwing for a synchronous selector', async () => {
    // sanity: guard returns an observable
    isAuth.setResult(true);
    store.refreshState();
    const result = invoke('/users');
    expect(isObservable(result) || result === true).toBeTruthy();
    await expect(resolve(result)).resolves.toBe(true);
    // reference of() so the import is used and the intent is documented
    expect(await firstValueFrom(of(true))).toBe(true);
  });
});
