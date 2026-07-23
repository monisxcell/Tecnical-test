import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  LoginCredentials,
  RegisterCredentials,
  TokenPair,
} from '../models/auth.model';

/** Typed client for the auth-service routes exposed through the gateway. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/api/auth`;

  login(credentials: LoginCredentials): Observable<TokenPair> {
    return this.http.post<TokenPair>(`${this.base}/login`, credentials);
  }

  /** Register returns 202 { status: 'accepted' } (anti-enumeration). */
  register(credentials: RegisterCredentials): Observable<{ status: string }> {
    return this.http.post<{ status: string }>(`${this.base}/register`, credentials);
  }

  refresh(refreshToken: string): Observable<TokenPair> {
    return this.http.post<TokenPair>(`${this.base}/refresh`, { refreshToken });
  }

  /** Logout revokes the access token server-side (204). */
  logout(refreshToken: string | null): Observable<void> {
    return this.http.post<void>(`${this.base}/logout`, { refreshToken });
  }
}
