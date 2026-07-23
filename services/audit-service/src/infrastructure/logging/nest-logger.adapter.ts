import { Injectable, Logger } from '@nestjs/common';
import { LoggerPort } from '../../application/ports/logger.port';

/**
 * Infrastructure adapter implementing the application {@link LoggerPort} on top
 * of the Nest logger (which is wired to pino for structured JSON output). This
 * keeps the framework logger out of the application layer.
 */
@Injectable()
export class NestLoggerAdapter implements LoggerPort {
  private readonly logger = new Logger('AuditApplication');

  info(message: string, context?: Record<string, unknown>): void {
    this.logger.log(this.format(message, context));
  }

  warn(message: string, context?: Record<string, unknown>): void {
    this.logger.warn(this.format(message, context));
  }

  error(message: string, context?: Record<string, unknown>): void {
    this.logger.error(this.format(message, context));
  }

  private format(message: string, context?: Record<string, unknown>): string {
    return context ? `${message} ${JSON.stringify(context)}` : message;
  }
}
