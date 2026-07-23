/** Token pair returned by POST /api/auth/login and /api/auth/refresh. */
export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterCredentials {
  email: string;
  password: string;
}

/** Claims carried by the access token (see auth-service jwt-token-signer). */
export interface JwtClaims {
  sub: string;
  roles: string[];
  type: 'access' | 'refresh';
  jti?: string;
  iss?: string;
  aud?: string;
  exp?: number;
  iat?: number;
}

/** The authenticated principal derived from the decoded access token. */
export interface AuthUser {
  id: string;
  roles: string[];
  isAdmin: boolean;
  expiresAt: number | null;
}
