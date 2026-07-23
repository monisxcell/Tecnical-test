import { Logger } from '@nestjs/common';
import { NestLoggerAdapter } from './nest-logger.adapter';

describe('NestLoggerAdapter', () => {
  it('formats message with context and forwards to the Nest logger', () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const adapter = new NestLoggerAdapter();

    adapter.warn('careful', { service: 'user' });
    adapter.error('boom');

    expect(warn).toHaveBeenCalledWith('careful {"service":"user"}');
    expect(error).toHaveBeenCalledWith('boom');

    warn.mockRestore();
    error.mockRestore();
  });
});
