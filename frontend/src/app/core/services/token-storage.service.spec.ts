import { TokenPair } from '../models/auth.model';
import { TokenStorageService } from './token-storage.service';

const tokens: TokenPair = {
  accessToken: 'a',
  refreshToken: 'r',
  tokenType: 'Bearer',
  expiresIn: 3600,
};

describe('TokenStorageService', () => {
  let service: TokenStorageService;

  beforeEach(() => {
    localStorage.clear();
    service = new TokenStorageService();
  });

  it('starts empty', () => {
    expect(service.accessToken).toBeNull();
    expect(service.refreshToken).toBeNull();
  });

  it('saves and reads the token pair', () => {
    service.save(tokens);
    expect(service.accessToken).toBe('a');
    expect(service.refreshToken).toBe('r');
  });

  it('clears stored tokens', () => {
    service.save(tokens);
    service.clear();
    expect(service.accessToken).toBeNull();
    expect(service.refreshToken).toBeNull();
  });

  it('degrades gracefully when storage throws', () => {
    const spy = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(service.accessToken).toBeNull();
    spy.mockRestore();
  });
});
