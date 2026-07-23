import { HttpErrorResponse } from '@angular/common/http';

/** Turns a gateway/service error into a clear, user-facing message. The
 *  services normalize errors to { statusCode, code, message, ... }; we prefer
 *  that message and add friendly text for the well-known edge statuses. */
export function toUserMessage(err: unknown, fallback = 'Ocurrió un error inesperado.'): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) {
      return 'No se pudo conectar con el servidor. Verifica tu conexión.';
    }
    if (err.status === 401) {
      return 'Credenciales inválidas o sesión expirada.';
    }
    if (err.status === 403) {
      return 'No tienes permisos para realizar esta acción.';
    }
    if (err.status === 429) {
      const retry = err.headers?.get('Retry-After');
      return retry
        ? `Demasiadas solicitudes. Intenta de nuevo en ${retry}s.`
        : 'Demasiadas solicitudes. Intenta de nuevo en unos segundos.';
    }
    if (err.status === 503 || err.status === 504) {
      return 'El servicio no está disponible en este momento. Intenta más tarde.';
    }
    const body = err.error as { message?: string | string[] } | null;
    if (body?.message) {
      return Array.isArray(body.message) ? body.message.join(' ') : body.message;
    }
    return err.message || fallback;
  }
  if (err instanceof Error) {
    return err.message || fallback;
  }
  return fallback;
}
