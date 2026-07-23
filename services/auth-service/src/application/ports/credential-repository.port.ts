import { Credential } from '../../domain/entities/credential.entity';
import { Email } from '../../domain/value-objects/email.vo';

export interface CredentialRepository {
  findByEmail(email: Email): Promise<Credential | null>;
  findById(id: string): Promise<Credential | null>;
  save(credential: Credential): Promise<void>;
}
