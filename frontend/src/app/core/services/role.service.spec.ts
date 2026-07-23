import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { RoleService } from './role.service';

describe('RoleService', () => {
  let service: RoleService;
  let httpMock: HttpTestingController;
  const base = `${environment.apiUrl}/api`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), RoleService],
    });
    service = TestBed.inject(RoleService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lists roles with default paging', () => {
    service.listRoles().subscribe();
    const req = httpMock.expectOne((r) => r.url === `${base}/roles`);
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('pageSize')).toBe('50');
    req.flush({ items: [], total: 0, page: 1, pageSize: 50 });
  });

  it('lists a user\'s roles', () => {
    service.listUserRoles('u1').subscribe();
    const req = httpMock.expectOne(`${base}/users/u1/roles`);
    expect(req.request.method).toBe('GET');
    req.flush({ userId: 'u1', roles: [] });
  });

  it('assigns a role', () => {
    service.assign('u1', 'r1').subscribe();
    const req = httpMock.expectOne(`${base}/users/u1/roles/r1`);
    expect(req.request.method).toBe('POST');
    req.flush({ userId: 'u1', roles: [] });
  });

  it('revokes a role', () => {
    service.revoke('u1', 'r1').subscribe();
    const req = httpMock.expectOne(`${base}/users/u1/roles/r1`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ status: 'revoked' });
  });
});
