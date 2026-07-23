import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { PasswordHasher } from '../../application/ports/password-hasher.port';

/**
 * Argon2id implementation of the {@link PasswordHasher} port. Argon2id is a
 * memory-hard KDF resistant to GPU/ASIC brute-forcing (OWASP-recommended).
 */
@Injectable()
export class Argon2PasswordHasher implements PasswordHasher {
  private readonly options: argon2.Options = {
    type: argon2.argon2id,
    memoryCost: 19456, // 19 MiB
    timeCost: 2,
    parallelism: 1,
  };

  /**
   * Fixed hash (same parameters as `options`) used only by {@link dummyVerify}
   * to equalize timing when there is no real credential. It corresponds to a
   * random, unknowable password, so it can never match a user input.
   */
  private static readonly DUMMY_HASH =
    '$argon2id$v=19$m=19456,t=2,p=1$dJh46n26sYTAV8foYC3J+w$kAf4TMDRo5Z+Dp/qdLiIx7pj3/DAcrCQP+NFd5iG/0k';

  hash(plain: string): Promise<string> {
    return argon2.hash(plain, this.options);
  }

  async verify(hash: string, plain: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, plain);
    } catch {
      return false;
    }
  }

  async dummyVerify(plain: string): Promise<void> {
    await this.verify(Argon2PasswordHasher.DUMMY_HASH, plain);
  }
}
