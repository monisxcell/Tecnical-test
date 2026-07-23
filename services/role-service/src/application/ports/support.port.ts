export interface IdGenerator {
  uuid(): string;
}

export interface Clock {
  now(): Date;
}
