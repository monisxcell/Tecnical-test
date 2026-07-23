import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { toUserMessage } from './http-error';

describe('toUserMessage', () => {
  it('maps a connectivity error (status 0)', () => {
    const err = new HttpErrorResponse({ status: 0 });
    expect(toUserMessage(err)).toContain('conectar');
  });

  it('maps 401 to invalid credentials/session', () => {
    expect(toUserMessage(new HttpErrorResponse({ status: 401 }))).toContain('inválidas');
  });

  it('maps 403 to a permissions message', () => {
    expect(toUserMessage(new HttpErrorResponse({ status: 403 }))).toContain('permisos');
  });

  it('maps 429 with Retry-After', () => {
    const err = new HttpErrorResponse({
      status: 429,
      headers: new HttpHeaders({ 'Retry-After': '30' }),
    });
    expect(toUserMessage(err)).toContain('30s');
  });

  it('maps 503/504 to unavailable', () => {
    expect(toUserMessage(new HttpErrorResponse({ status: 503 }))).toContain('disponible');
  });

  it('prefers the normalized service message', () => {
    const err = new HttpErrorResponse({ status: 400, error: { message: 'email inválido' } });
    expect(toUserMessage(err)).toBe('email inválido');
  });

  it('joins an array of validation messages', () => {
    const err = new HttpErrorResponse({
      status: 400,
      error: { message: ['a requerido', 'b requerido'] },
    });
    expect(toUserMessage(err)).toBe('a requerido b requerido');
  });

  it('falls back for a plain Error', () => {
    expect(toUserMessage(new Error('kaboom'))).toBe('kaboom');
  });

  it('uses the default for unknown values', () => {
    expect(toUserMessage(null)).toContain('inesperado');
  });
});
