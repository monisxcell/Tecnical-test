import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { Clock, IdGenerator } from '../../application/ports/support.port';

@Injectable()
export class UuidGenerator implements IdGenerator {
  uuid(): string {
    return uuidv4();
  }
}

@Injectable()
export class SystemClock implements Clock {
  /** Epoch milliseconds; used to measure end-to-end request latency. */
  now(): number {
    return Date.now();
  }
}
