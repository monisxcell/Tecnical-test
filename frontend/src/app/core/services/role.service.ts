import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PagedRoles, UserRoles } from '../models/role.model';

/** Typed client for role-service routes exposed through the gateway. */
@Injectable({ providedIn: 'root' })
export class RoleService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/api`;

  listRoles(page = 1, pageSize = 50): Observable<PagedRoles> {
    const params = new HttpParams()
      .set('page', String(page))
      .set('pageSize', String(pageSize));
    return this.http.get<PagedRoles>(`${this.base}/roles`, { params });
  }

  listUserRoles(userId: string): Observable<UserRoles> {
    return this.http.get<UserRoles>(`${this.base}/users/${userId}/roles`);
  }

  /** Assign returns 201 with the updated assignment view (role-service). */
  assign(userId: string, roleId: string): Observable<UserRoles> {
    return this.http.post<UserRoles>(
      `${this.base}/users/${userId}/roles/${roleId}`,
      {},
    );
  }

  /** Revoke returns 200; the body is not consumed by the UI. */
  revoke(userId: string, roleId: string): Observable<{ status: string }> {
    return this.http.delete<{ status: string }>(
      `${this.base}/users/${userId}/roles/${roleId}`,
    );
  }
}
