import {
  HttpClient,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Store } from '@ngrx/store';
import { provideMockStore } from '@ngrx/store/testing';
import { Subject, of } from 'rxjs';
import { TokenPair } from '../models/auth.model';
import { AuthActions } from '../../store/auth/auth.actions';
import { AuthService } from '../services/auth.service';
import { TokenStorageService } from '../services/token-storage.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let storage: { accessToken: string | null; refreshToken: string | null; save: jest.Mock; clear: jest.Mock };
  let auth: { refresh: jest.Mock };

  function setup(): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideMockStore(),
        { provide: TokenStorageService, useValue: storage },
        { provide: AuthService, useValue: auth },
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  }

  afterEach(() => httpMock?.verify());

  it('attaches the bearer token to protected requests', () => {
    storage = { accessToken: 'tok', refreshToken: 'r', save: jest.fn(), clear: jest.fn() };
    auth = { refresh: jest.fn() };
    setup();

    http.get('/api/users').subscribe();
    const req = httpMock.expectOne('/api/users');
    expect(req.request.headers.get('Authorization')).toBe('Bearer tok');
    req.flush([]);
  });

  it('does not attach a token to auth endpoints', () => {
    storage = { accessToken: 'tok', refreshToken: 'r', save: jest.fn(), clear: jest.fn() };
    auth = { refresh: jest.fn() };
    setup();

    http.post('/api/auth/login', {}).subscribe();
    const req = httpMock.expectOne('/api/auth/login');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('refreshes the token and replays the request on 401', () => {
    storage = { accessToken: 'old', refreshToken: 'r', save: jest.fn(), clear: jest.fn() };
    const future = Math.floor(Date.now() / 1000) + 3600;
    const newToken =
      btoa('{"alg":"HS256"}').replace(/=+$/, '') +
      '.' +
      btoa(JSON.stringify({ sub: 'u1', roles: ['admin'], type: 'access', exp: future }))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '') +
      '.sig';
    const pair: TokenPair = { accessToken: newToken, refreshToken: 'r2', tokenType: 'Bearer', expiresIn: 3600 };
    auth = { refresh: jest.fn().mockReturnValue(of(pair)) };
    setup();

    let body: unknown;
    http.get('/api/users').subscribe((res) => (body = res));

    const first = httpMock.expectOne('/api/users');
    expect(first.request.headers.get('Authorization')).toBe('Bearer old');
    first.flush({ error: 'unauthorized' }, { status: 401, statusText: 'Unauthorized' });

    // The interceptor refreshed and replayed with the new token.
    const retry = httpMock.expectOne('/api/users');
    expect(retry.request.headers.get('Authorization')).toBe(`Bearer ${newToken}`);
    retry.flush({ ok: true });

    expect(auth.refresh).toHaveBeenCalledWith('r');
    expect(storage.save).toHaveBeenCalledWith(pair);
    expect(body).toEqual({ ok: true });
  });

  it('errors every concurrent request and logs out when the refresh fails', () => {
    storage = { accessToken: 'old', refreshToken: 'r', save: jest.fn(), clear: jest.fn() };
    // The refresh stays pending (Subject) so a second 401 arrives while it is
    // in flight — modelling true concurrency, then it fails.
    const refreshGate = new Subject<TokenPair>();
    auth = { refresh: jest.fn().mockReturnValue(refreshGate.asObservable()) };
    setup();
    const store = TestBed.inject(Store);
    const dispatch = jest.spyOn(store, 'dispatch');

    let firstErrored = false;
    let secondErrored = false;
    http.get('/api/users').subscribe({ error: () => (firstErrored = true) });
    http.get('/api/roles').subscribe({ error: () => (secondErrored = true) });

    // Both requests get a 401. The first triggers the refresh (leader); the
    // second parks on the shared gate (waiter) while the refresh is pending.
    httpMock.expectOne('/api/users').flush({}, { status: 401, statusText: 'Unauthorized' });
    httpMock.expectOne('/api/roles').flush({}, { status: 401, statusText: 'Unauthorized' });

    // Nothing should have resolved or errored yet: the refresh is in flight.
    expect(firstErrored).toBe(false);
    expect(secondErrored).toBe(false);

    // The single shared refresh now fails.
    refreshGate.error(new Error('refresh failed'));

    // Neither request hangs: both error out (the previously reported bug).
    expect(firstErrored).toBe(true);
    expect(secondErrored).toBe(true);
    // Refresh attempted once (shared), and logout dispatched exactly once.
    expect(auth.refresh).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith(AuthActions.logout());
    expect(
      dispatch.mock.calls.filter((c) => c[0].type === AuthActions.logout.type),
    ).toHaveLength(1);
  });
});
