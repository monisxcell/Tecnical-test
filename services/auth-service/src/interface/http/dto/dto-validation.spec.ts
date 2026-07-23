import { validateSync } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { LoginRequestDto } from './login-request.dto';
import { LogoutRequestDto } from './logout-request.dto';
import { RefreshRequestDto } from './refresh-request.dto';
import { RegisterRequestDto } from './register-request.dto';

const validate = <T extends object>(cls: new () => T, payload: object) =>
  validateSync(plainToInstance(cls, payload));

const JWT =
  'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.3Q9m0y0m0y0m0y0m0y0m0y0m0y0m0y0m0y0m0y0';

describe('DTO validation', () => {
  it('RegisterRequestDto accepts valid input', () => {
    expect(
      validate(RegisterRequestDto, {
        email: 'user@acme.com',
        password: 'secret123',
      }),
    ).toHaveLength(0);
  });

  it('RegisterRequestDto rejects a bad email and short password', () => {
    expect(
      validate(RegisterRequestDto, { email: 'nope', password: 'short' }).length,
    ).toBeGreaterThan(0);
  });

  it('LoginRequestDto requires a non-empty password', () => {
    expect(
      validate(LoginRequestDto, { email: 'user@acme.com', password: '' })
        .length,
    ).toBeGreaterThan(0);
  });

  it('RefreshRequestDto requires a JWT-shaped token', () => {
    expect(
      validate(RefreshRequestDto, { refreshToken: 'not-a-jwt' }).length,
    ).toBeGreaterThan(0);
    expect(validate(RefreshRequestDto, { refreshToken: JWT })).toHaveLength(0);
  });

  it('LogoutRequestDto allows an omitted refresh token', () => {
    expect(validate(LogoutRequestDto, {})).toHaveLength(0);
    expect(validate(LogoutRequestDto, { refreshToken: JWT })).toHaveLength(0);
  });
});
