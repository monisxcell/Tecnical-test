import { Logger } from '@nestjs/common';
import { NestLoggerAdapter } from './nest-logger.adapter';

describe('NestLoggerAdapter', () => {
  it('warns, appending JSON context when present', () => {
    const spy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const adapter = new NestLoggerAdapter();

    adapter.warn('something', { userId: 'u1' });
    expect(spy).toHaveBeenCalledWith('something {"userId":"u1"}');

    adapter.warn('plain');
    expect(spy).toHaveBeenCalledWith('plain');
    spy.mockRestore();
  });

  it('errors, appending JSON context when present', () => {
    const spy = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const adapter = new NestLoggerAdapter();

    adapter.error('boom', { error: 'x' });
    expect(spy).toHaveBeenCalledWith('boom {"error":"x"}');
    spy.mockRestore();
  });
});
