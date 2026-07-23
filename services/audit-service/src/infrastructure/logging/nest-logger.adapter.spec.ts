import { Logger } from '@nestjs/common';
import { NestLoggerAdapter } from './nest-logger.adapter';

describe('NestLoggerAdapter', () => {
  it('forwards levels to the Nest logger, appending JSON context', () => {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();

    const adapter = new NestLoggerAdapter();
    adapter.info('stored', { eventId: 'e1' });
    adapter.warn('retry', { attempt: 1 });
    adapter.error('boom');

    expect(log).toHaveBeenCalledWith('stored {"eventId":"e1"}');
    expect(warn).toHaveBeenCalledWith('retry {"attempt":1}');
    expect(error).toHaveBeenCalledWith('boom');

    log.mockRestore();
    warn.mockRestore();
    error.mockRestore();
  });
});
