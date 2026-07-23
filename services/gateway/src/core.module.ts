import { Global, Module } from '@nestjs/common';

import { APP_CONFIG, loadConfig } from './infrastructure/config/configuration';
import { REDIS_CLIENT, redisProvider } from './infrastructure/redis/redis.provider';

/**
 * Global module exposing the shared application config and the single Redis
 * connection. Making these providers global lets them be injected anywhere —
 * including the async `ThrottlerModule` options factory, whose `inject` tokens
 * are resolved from the global (or imported) scope, not from `AppModule`'s own
 * provider list.
 */
@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useValue: loadConfig() }, redisProvider],
  exports: [APP_CONFIG, REDIS_CLIENT],
})
export class CoreModule {}
