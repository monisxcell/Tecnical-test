import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { UserService } from './user.service';

describe('UserService', () => {
  let service: UserService;
  let httpMock: HttpTestingController;
  const base = `${environment.apiUrl}/api`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), UserService],
    });
    service = TestBed.inject(UserService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lists users with pagination + active query params', () => {
    service.list({ page: 2, pageSize: 10, active: true }).subscribe();
    const req = httpMock.expectOne(
      (r) => r.url === `${base}/users` && r.method === 'GET',
    );
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('pageSize')).toBe('10');
    expect(req.request.params.get('active')).toBe('true');
    req.flush({ items: [], total: 0, page: 2, pageSize: 10 });
  });

  it('omits query params when not provided', () => {
    service.list().subscribe();
    const req = httpMock.expectOne(`${base}/users`);
    expect(req.request.params.keys()).toHaveLength(0);
    req.flush({ items: [], total: 0, page: 1, pageSize: 20 });
  });

  it('gets a user by id', () => {
    service.getById('u1').subscribe();
    const req = httpMock.expectOne(`${base}/users/u1`);
    expect(req.request.method).toBe('GET');
    req.flush({});
  });

  it('gets the aggregated BFF view', () => {
    service.getAggregated('u1').subscribe();
    const req = httpMock.expectOne(`${base}/bff/users/u1`);
    expect(req.request.method).toBe('GET');
    req.flush({ user: {}, roles: null, degraded: false, warnings: [] });
  });

  it('creates a user', () => {
    service.create({ email: 'a@b.c', name: 'Ada' }).subscribe();
    const req = httpMock.expectOne(`${base}/users`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'a@b.c', name: 'Ada' });
    req.flush({});
  });

  it('updates a user', () => {
    service.update('u1', { name: 'New', active: false }).subscribe();
    const req = httpMock.expectOne(`${base}/users/u1`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ name: 'New', active: false });
    req.flush({});
  });

  it('removes a user', () => {
    service.remove('u1').subscribe();
    const req = httpMock.expectOne(`${base}/users/u1`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ status: 'deleted' });
  });
});
