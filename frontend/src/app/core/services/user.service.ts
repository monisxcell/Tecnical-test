import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AggregatedUser,
  CreateUserRequest,
  ListUsersQuery,
  PagedUsers,
  UpdateUserRequest,
  UserProfile,
} from '../models/user.model';

/** Typed client for user-service (and the BFF aggregate) via the gateway. */
@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/api`;

  list(query: ListUsersQuery = {}): Observable<PagedUsers> {
    let params = new HttpParams();
    if (query.page != null) params = params.set('page', String(query.page));
    if (query.pageSize != null) params = params.set('pageSize', String(query.pageSize));
    if (query.active != null) params = params.set('active', String(query.active));
    return this.http.get<PagedUsers>(`${this.base}/users`, { params });
  }

  getById(id: string): Observable<UserProfile> {
    return this.http.get<UserProfile>(`${this.base}/users/${id}`);
  }

  /** Aggregated profile + roles in one call (tolerates partial failure). */
  getAggregated(id: string): Observable<AggregatedUser> {
    return this.http.get<AggregatedUser>(`${this.base}/bff/users/${id}`);
  }

  create(payload: CreateUserRequest): Observable<UserProfile> {
    return this.http.post<UserProfile>(`${this.base}/users`, payload);
  }

  update(id: string, payload: UpdateUserRequest): Observable<UserProfile> {
    return this.http.patch<UserProfile>(`${this.base}/users/${id}`, payload);
  }

  remove(id: string): Observable<{ status: string }> {
    return this.http.delete<{ status: string }>(`${this.base}/users/${id}`);
  }
}
