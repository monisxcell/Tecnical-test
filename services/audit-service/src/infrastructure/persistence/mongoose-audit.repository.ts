import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model } from 'mongoose';
import { AuditRecord } from '../../domain/entities/audit-record.entity';
import {
  AuditPage,
  AuditPageQuery,
  AuditRepository,
  SaveResult,
} from '../../application/ports/audit-repository.port';
import {
  AuditRecordDocument,
  AUDIT_MODEL,
} from './audit-record.schema';
import { toDocument, toDomain } from './audit.mapper';

/** MongoDB duplicate-key error code. */
const DUPLICATE_KEY = 11000;

/**
 * Mongoose implementation of the {@link AuditRepository} port. Confines all
 * persistence concerns to infrastructure; the domain and use cases stay pure.
 */
@Injectable()
export class MongooseAuditRepository implements AuditRepository {
  constructor(
    @InjectModel(AUDIT_MODEL)
    private readonly model: Model<AuditRecordDocument>,
  ) {}

  async save(record: AuditRecord): Promise<SaveResult> {
    try {
      await this.model.create(toDocument(record));
      return { deduplicated: false };
    } catch (err) {
      // The unique index on `eventId` makes inserts idempotent: a redelivered
      // event surfaces as a duplicate-key error, which we treat as an
      // already-persisted record rather than a failure (doc 5.4).
      if (this.isDuplicateKey(err)) {
        return { deduplicated: true };
      }
      throw err;
    }
  }

  async findByEventId(eventId: string): Promise<AuditRecord | null> {
    const doc = await this.model.findOne({ eventId }).lean().exec();
    return doc ? toDomain(doc as AuditRecordDocument) : null;
  }

  async list(query: AuditPageQuery): Promise<AuditPage> {
    const filter = this.buildFilter(query);
    const [docs, total] = await Promise.all([
      this.model
        .find(filter)
        .sort({ recordedAt: -1 })
        .skip(query.offset)
        .limit(query.limit)
        .lean()
        .exec(),
      this.model.countDocuments(filter).exec(),
    ]);
    return {
      items: docs.map((d) => toDomain(d as AuditRecordDocument)),
      total,
    };
  }

  private buildFilter(query: AuditPageQuery): FilterQuery<AuditRecordDocument> {
    const { filter } = query;
    const mongo: FilterQuery<AuditRecordDocument> = {};
    if (filter.eventType) mongo.eventType = filter.eventType;
    if (filter.producer) mongo.producer = filter.producer;
    if (filter.actorUserId) mongo.actorUserId = filter.actorUserId;
    if (filter.from || filter.to) {
      const range: Record<string, Date> = {};
      if (filter.from) range.$gte = filter.from;
      if (filter.to) range.$lte = filter.to;
      mongo.occurredAt = range;
    }
    return mongo;
  }

  private isDuplicateKey(err: unknown): boolean {
    return (
      typeof err === 'object' &&
      err !== null &&
      (err as { code?: number }).code === DUPLICATE_KEY
    );
  }
}
