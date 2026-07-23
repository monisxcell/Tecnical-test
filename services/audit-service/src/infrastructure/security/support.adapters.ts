import { Injectable } from '@nestjs/common';
import { Clock } from '../../application/ports/support.port';

/** System clock adapter for the {@link Clock} port. */
@Injectable()
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
