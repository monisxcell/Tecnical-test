/**
 * Outbound port to fetch the roles currently assigned to a user from the
 * authorization context (role-service). Implemented by an HTTP adapter in
 * infrastructure. role-service is the source of truth; the resolved role names
 * are embedded in the JWT `roles` claim at issuance time, so a role change is
 * reflected on the next login/refresh (stateless token).
 */
export interface RolesProvider {
  /** Returns the role names for a user, or throws on transport failure. */
  getRolesForUser(userId: string): Promise<string[]>;
}
