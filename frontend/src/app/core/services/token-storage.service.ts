import { Injectable } from '@angular/core';
import { TokenPair } from '../models/auth.model';

const ACCESS_KEY = 'usersys.accessToken';
const REFRESH_KEY = 'usersys.refreshToken';

/** Persists the JWT pair so a page reload keeps the session. Isolated behind a
 *  service so the storage mechanism (localStorage) is easy to swap/mocking. */
@Injectable({ providedIn: 'root' })
export class TokenStorageService {
  get accessToken(): string | null {
    return this.safeGet(ACCESS_KEY);
  }

  get refreshToken(): string | null {
    return this.safeGet(REFRESH_KEY);
  }

  save(tokens: TokenPair): void {
    this.safeSet(ACCESS_KEY, tokens.accessToken);
    this.safeSet(REFRESH_KEY, tokens.refreshToken);
  }

  clear(): void {
    try {
      localStorage.removeItem(ACCESS_KEY);
      localStorage.removeItem(REFRESH_KEY);
    } catch {
      /* storage unavailable */
    }
  }

  private safeGet(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private safeSet(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* storage unavailable */
    }
  }
}
