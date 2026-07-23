import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { AppConfig } from '../../../infrastructure/config/configuration';
import {
  INTERNAL_API_KEY_HEADER,
  InternalApiKeyGuard,
} from './internal-api-key.guard';

function contextWith(headers: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
  } as unknown as ExecutionContext;
}

function guardWith(apiKey: string): InternalApiKeyGuard {
  return new InternalApiKeyGuard({ internal: { apiKey } } as AppConfig);
}

describe('InternalApiKeyGuard', () => {
  it('allows a request presenting the exact configured key', () => {
    const guard = guardWith('shared-secret');
    const ctx = contextWith({ [INTERNAL_API_KEY_HEADER]: 'shared-secret' });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('rejects a request with a wrong key', () => {
    const guard = guardWith('shared-secret');
    const ctx = contextWith({ [INTERNAL_API_KEY_HEADER]: 'nope' });
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('rejects a key of a different length (constant-time length guard)', () => {
    const guard = guardWith('shared-secret');
    const ctx = contextWith({ [INTERNAL_API_KEY_HEADER]: 'short' });
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('rejects when the header is missing', () => {
    const guard = guardWith('shared-secret');
    expect(() => guard.canActivate(contextWith({}))).toThrow(
      UnauthorizedException,
    );
  });

  it('fail-closed: rejects every request when no key is configured', () => {
    const guard = guardWith('');
    const ctx = contextWith({ [INTERNAL_API_KEY_HEADER]: 'anything' });
    expect(() => guard.canActivate(ctx)).toThrow('Internal endpoint disabled');
  });

  it('takes the first value when the header arrives as an array', () => {
    const guard = guardWith('shared-secret');
    const ctx = contextWith({
      [INTERNAL_API_KEY_HEADER]: ['shared-secret', 'x'],
    });
    expect(guard.canActivate(ctx)).toBe(true);
  });
});
