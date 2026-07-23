import { Logger } from '@nestjs/common';
import { NestLoggerAdapter } from './nest-logger.adapter';

describe('NestLoggerAdapter', () => {
  it('formats warn messages with context as JSON', () => {
    const spy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const adapter = new NestLoggerAdapter();
    adapter.warn('something', { userId: 'u-1' });
    expect(spy).toHaveBeenCalledWith('something {"userId":"u-1"}');
    spy.mockRestore();
  });

  it('formats error messages without context', () => {
    const spy = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const adapter = new NestLoggerAdapter();
    adapter.error('boom');
    expect(spy).toHaveBeenCalledWith('boom');
    spy.mockRestore();
  });
});
