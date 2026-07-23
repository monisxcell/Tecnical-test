/**
 * Abstracts the password hashing algorithm (argon2/bcrypt). The domain never
 * depends on a concrete crypto library.
 */
export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  verify(hash: string, plain: string): Promise<boolean>;
  /**
   * Performs a verification against a fixed internal hash to equalize response
   * time when there is no real credential to check (anti user-enumeration by
   * timing). The result is meaningless and must be discarded.
   */
  dummyVerify(plain: string): Promise<void>;
}
