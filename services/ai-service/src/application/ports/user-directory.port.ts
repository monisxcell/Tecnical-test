/** A user profile as exposed by user-service (subset used for reporting). */
export interface UserRecord {
  id: string;
  email: string;
  name: string;
  active: boolean;
  createdAt?: string;
}

/** Credentials/correlation propagated on the outbound call to user-service. */
export interface CallerContext {
  bearerToken: string;
  traceId: string | null;
}

/**
 * Read access to the User bounded context over REST (architecture doc 3.1:
 * synchronous service-to-service call). The caller's JWT is propagated so
 * user-service applies its own fine-grained authorization. Infrastructure
 * implements this against `USER_SERVICE_URL`.
 */
export interface UserDirectory {
  listUsers(caller: CallerContext): Promise<UserRecord[]>;
}
