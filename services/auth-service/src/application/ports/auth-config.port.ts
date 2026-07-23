/**
 * Application-level configuration relevant to token issuance. Values come from
 * environment variables, resolved in the composition root.
 */
export interface AuthConfig {
  accessTtlSeconds: number;
  refreshTtlSeconds: number;
}
