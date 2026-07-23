import { Logger } from '@nestjs/common';
import { NestLoggerAdapter } from './nest-logger.adapter';

describe('NestLoggerAdapter', () => {
  it('forwards messages with serialized context to the Nest logger', () => {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();

    const adapter = new NestLoggerAdapter();
    adapter.info('hello', { a: 1 });
    adapter.warn('careful');
    adapter.error('boom', { code: 'X' });

    expect(log).toHaveBeenCalledWith('hello {"a":1}');
    expect(warn).toHaveBeenCalledWith('careful');
    expect(error).toHaveBeenCalledWith('boom {"code":"X"}');

    log.mockRestore();
    warn.mockRestore();
    error.mockRestore();
  });
});
