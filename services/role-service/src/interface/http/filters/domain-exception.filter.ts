import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import {
  DomainError,
  InvalidPermissionError,
  InvalidRoleDescriptionError,
  InvalidRoleNameError,
  InvalidTokenError,
  InvalidUserIdError,
  RoleAlreadyAssignedError,
  RoleAssignmentNotFoundError,
  RoleInUseError,
  RoleNameAlreadyInUseError,
  RoleNotFoundError,
} from '../../../domain/errors/domain-error';

/**
 * Centralized error handling. Maps domain errors to HTTP status codes and
 * returns a consistent JSON envelope with the correlation id. Prevents leaking
 * stack traces or internal details to clients.
 */
@Catch()
export class DomainExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(DomainExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const { status, code, message } = this.resolve(exception);

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        `Unhandled error on ${request.method} ${request.url}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(status).json({
      statusCode: status,
      code,
      message,
      path: request.url,
      timestamp: new Date().toISOString(),
      traceId: (request.headers['x-request-id'] as string) ?? null,
    });
  }

  private resolve(exception: unknown): {
    status: number;
    code: string;
    message: string | string[];
  } {
    if (exception instanceof DomainError) {
      return {
        status: this.statusForDomainError(exception),
        code: exception.code,
        message: exception.message,
      };
    }

    if (exception instanceof HttpException) {
      const res = exception.getResponse();
      const message =
        typeof res === 'string'
          ? res
          : ((res as Record<string, unknown>).message as string) ??
            exception.message;
      return {
        status: exception.getStatus(),
        code: this.codeForStatus(exception.getStatus()),
        message,
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    };
  }

  private statusForDomainError(error: DomainError): number {
    if (error instanceof InvalidTokenError) {
      return HttpStatus.UNAUTHORIZED;
    }
    if (
      error instanceof RoleNotFoundError ||
      error instanceof RoleAssignmentNotFoundError
    ) {
      return HttpStatus.NOT_FOUND;
    }
    if (
      error instanceof RoleNameAlreadyInUseError ||
      error instanceof RoleAlreadyAssignedError ||
      error instanceof RoleInUseError
    ) {
      return HttpStatus.CONFLICT;
    }
    if (
      error instanceof InvalidRoleNameError ||
      error instanceof InvalidRoleDescriptionError ||
      error instanceof InvalidPermissionError ||
      error instanceof InvalidUserIdError
    ) {
      return HttpStatus.BAD_REQUEST;
    }
    return HttpStatus.BAD_REQUEST;
  }

  private codeForStatus(status: number): string {
    switch (status) {
      case HttpStatus.UNAUTHORIZED:
        return 'UNAUTHORIZED';
      case HttpStatus.FORBIDDEN:
        return 'FORBIDDEN';
      case HttpStatus.NOT_FOUND:
        return 'NOT_FOUND';
      case HttpStatus.TOO_MANY_REQUESTS:
        return 'RATE_LIMITED';
      case HttpStatus.BAD_REQUEST:
        return 'BAD_REQUEST';
      default:
        return 'ERROR';
    }
  }
}
