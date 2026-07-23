import { Logger } from '@nestjs/common';
import { NestLoggerAdapter } from './nest-logger.adapter';

describe('NestLoggerAdapter', () => {
  it('formats warn/error with serialized context', () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const adapter = new NestLoggerAdapter();

    adapter.warn('careful', { roleId: 'r-1' });
    adapter.error('boom');

    expect(warn).toHaveBeenCalledWith('careful {"roleId":"r-1"}');
    expect(error).toHaveBeenCalledWith('boom');

    warn.mockRestore();
    error.mockRestore();
  });
});
