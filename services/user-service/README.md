# user-service

User bounded context: profile lifecycle (create, read, update, deactivate)
with cache-aside reads and domain events. Built with NestJS + TypeScript
following Clean Architecture (see `docs/01-arquitectura.md`).

## Architecture

Dependencies point inward (`interface → application → domain`). Frameworks
(NestJS, TypeORM, amqplib, ioredis) live only in `infrastructure`/`interface`;
the application layer is 100% framework-free (use cases are plain TS classes
wired via factories in `app.module.ts`).

```
src/
  domain/          # User aggregate, value objects, domain events, errors (pure TS)
  application/     # use cases + ports (interfaces)
  infrastructure/  # TypeORM repo, Redis cache, RabbitMQ, JWT verifier, config
  interface/       # REST controllers, DTOs, guard, exception filter, mappers
  app.module.ts    # composition root (binds ports -> adapters)
  main.ts          # bootstrap
```

The application layer defines **ports** (`UserRepository`, `UserCache`,
`EventPublisher`, `TokenVerifier`, `LoggerPort`, ...) that infrastructure
adapters implement, so the domain and use cases never depend on a concrete
framework or library.

## Persistence & infrastructure

- **PostgreSQL** (schema `user`, table `users`) via TypeORM. This schema is kept
  strictly separate from the `auth`/`role` tables that share the same physical
  instance; no cross-schema joins are performed (architecture doc 4.1). Schema
  auto-sync is enabled for local development and disabled when
  `NODE_ENV=production` (migrations would be used there).
- **Redis** for cache-aside of profiles (`user:profile:<id>`, TTL
  `USER_CACHE_TTL`). Reads populate the cache; updates/deletes invalidate it.
  Cache access is best-effort: a Redis failure degrades to PostgreSQL and never
  fails a request.
- **RabbitMQ** topic exchange `domain.events` for publishing domain events
  (persistent messages + publisher confirms).

## Endpoints

Business routes are served under the `/api` prefix; `/health` stays at the root
for the container probe. Every `/api/users*` route requires a valid Bearer
access token issued by auth-service (`JwtAuthGuard`) and is rate-limited
(`ThrottlerGuard`).

| Method | Path              | Authorization        | Description |
|--------|-------------------|----------------------|-------------|
| POST   | `/api/users`      | admin                | Create a profile (`email`, `name`, optional `id`). Returns `201` with the profile view. |
| GET    | `/api/users`      | admin                | List profiles, paginated (`page`, `pageSize`, optional `active`). Emails are masked in the collection. |
| GET    | `/api/users/:id`  | admin **or** owner   | Get a profile by id (cache-aside). Full email. `404` if not found, `403` if not owner/admin. |
| PATCH  | `/api/users/:id`  | admin **or** owner   | Update `name` and/or `active`. Returns the updated view. |
| DELETE | `/api/users/:id`  | admin                | Soft-delete (deactivate). Returns `{ status: 'deleted' }`. |
| GET    | `/health`         | public               | Liveness/readiness (`@nestjs/terminus`, pings Postgres and Redis). |

Input is validated with `class-validator` DTOs (whitelist +
`forbidNonWhitelisted`), the JSON body is capped at 16 KB, path ids must be
UUID v4, and errors are normalized by a central exception filter into
`{ statusCode, code, message, path, timestamp, traceId }`.

### Authorization model (OWASP A01)

Authentication (a valid token) is not sufficient: fine-grained authorization
(architecture doc 5.2) is enforced per route on top of `JwtAuthGuard`.

- **Admin** — a caller whose `roles` claim intersects `USER_ADMIN_ROLES`
  (default `admin`, case-insensitive, fail-closed) — may do everything: create,
  list, and read/update/delete any profile.
- **Self-service** — a plain authenticated user — may only **read and update
  their own** profile (`:id` === token `subject`, enforced by
  `OwnershipOrAdminGuard`). They cannot list all users, create arbitrary
  profiles, delete profiles, or read/modify someone else's profile; those
  attempts return `403`.

Guards: `AdminGuard` on `POST /`, `GET /` and `DELETE /:id`;
`OwnershipOrAdminGuard` on `GET /:id` and `PATCH /:id`. The email is masked in
the (admin-only) collection response to prevent address harvesting; the
detail/self view returns the full address to the admin/owner.

### Profile view shape

```json
{
  "id": "uuid",
  "email": "user@acme.com",
  "name": "Ada Lovelace",
  "active": true,
  "createdAt": "2026-07-21T10:00:00.000Z",
  "updatedAt": "2026-07-21T10:00:00.000Z"
}
```

### Rate limiting

Mutations (`POST`, `PATCH`, `DELETE`) are throttled (`@nestjs/throttler`) to
blunt abuse (architecture doc 5.3). Defaults: `USER_THROTTLE_LIMIT=20` requests
per `USER_THROTTLE_TTL=60` seconds. For a multi-instance deployment this should
be backed by the shared Redis store.

## Events published

Topic exchange `domain.events`, envelope per architecture doc section 3.2
(`eventId`, `eventType`, `occurredAt`, `producer`, `version`, `actor`,
`payload`, `traceId`). Payloads mask the email and never contain secrets.

| Routing key        | Trigger                          | Payload |
|--------------------|----------------------------------|---------|
| `user.registered`  | Profile created                  | `{ userId, email (masked), name }` |
| `user.updated`     | Profile updated (name/active)    | `{ userId, email (masked), changed: string[] }` |
| `user.deleted`     | Profile deactivated (soft-delete)| `{ userId, email (masked) }` |

The envelope `actor.userId` is the **authenticated caller** (`req.auth.subject`)
for non-repudiation; the affected profile id stays in the `payload`. Event
publication is best-effort and off the critical path: if the broker is
unavailable the write still succeeds and the failure is logged.

## Events consumed: profile provisioning

The service binds a durable queue **`user.provisioning`** to the routing key
**`auth.credential.registered`** on the `domain.events` exchange (with
`user.provisioning.dlx` → `user.provisioning.dlq` for dead letters). On each
event it provisions the profile via the existing `CreateUser` use case with
`{ id: userId, email, name: <email local-part> }`, so `user.registered` still
fires downstream (correct event chain).

Delivery is **at-least-once**, so the consumer is **idempotent**: a profile that
already exists is acked without duplicating. Malformed/poison messages (bad JSON,
missing fields, invalid email) are dead-lettered; unexpected transient failures
are nacked with requeue for redelivery. The AMQP wiring lives in
`infrastructure/messaging/rabbitmq-provisioning-consumer.ts`; the decision logic
is the framework-free `application/use-cases/provision-user.use-case.ts`.

## Relationship with auth-service

Credentials (email + password) are owned by **auth-service**; this service owns
the **profile** (display name, active/inactive lifecycle) and holds no secrets.
The two bounded contexts are aligned by a shared user identifier: `CreateUser`
accepts an optional `id` so the gateway (or an orchestration step following an
auth registration) can create the profile using the same subject id as the
credential. When `id` is omitted the service generates a fresh UUID. There is no
synchronous or DB-level coupling between the two contexts.

## JWT verification: HS256 (dev) → RS256/JWKS (target)

Access tokens are verified **locally** on every request (distributed validation,
architecture doc 5.1) — no call to auth-service per request. The provided
`.env.example` ships a single symmetric `JWT_SECRET`, so the current verifier
uses **HS256** with the same secret auth-service signs with.

Verification is hidden behind the `TokenVerifier` port, and `JwtTokenVerifier`:

- pins the accepted algorithm (`algorithms: [alg]`), rejecting `alg: none` and
  algorithm-confusion attacks;
- validates `iss` / `aud` / `exp`;
- requires an **access** token (refresh tokens are rejected).

Migrating to the architecture's target RS256 + JWKS design requires only
providing `JWT_PUBLIC_KEY` and setting `JWT_ALG=RS256`; the guard and use cases
depend solely on the port and are unaffected. In HS256 mode the service **fails
closed at startup** if `JWT_SECRET` is missing or shorter than 32 bytes.

## Configuration

Read from environment (no secrets hardcoded). Consumed keys:

| Variable | Default | Notes |
|----------|---------|-------|
| `PORT` | `3000` | Internal HTTP port |
| `POSTGRES_HOST` / `POSTGRES_PORT` / `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | localhost:5432/app/usersystem | PostgreSQL |
| `REDIS_HOST` / `REDIS_PORT` | localhost:6379 | Redis |
| `RABBITMQ_URL` | `amqp://guest:guest@localhost:5672` | RabbitMQ |
| `JWT_SECRET` | — | HS256 secret (must match auth-service; required in dev) |
| `JWT_ALG` | `HS256` | `HS256` or `RS256` (optional) |
| `JWT_PUBLIC_KEY` | — | RS256 public key (target mode) |
| `JWT_ISSUER` / `JWT_AUDIENCE` | `auth-service` / `usersystem` | Expected token claims |
| `USER_CACHE_TTL` | `300` | Profile cache TTL (seconds) |
| `USER_ADMIN_ROLES` | `admin` | Comma-separated roles allowed to manage any profile |
| `USER_THROTTLE_TTL` / `USER_THROTTLE_LIMIT` | `60` / `20` | Rate limit (applies to all routes, reads and mutations) |
| `USER_PROVISIONING_PREFETCH` | `10` | Unacked window of the provisioning consumer (competing consumers) |

## Running

### With Docker Compose (from the repository root)

```bash
cp .env.example .env    # fill in the values
docker compose up --build user-service
```

The service depends on healthy `postgres` and `rabbitmq`, and on `auth-service`
being started.

### Locally

```bash
npm install
npm run start:dev
```

## Tests

```bash
npm test -- --coverage
```

Unit tests prioritize the domain (User aggregate, value objects) and use cases
(create, get, list, update, delete, token verification) plus adapters (JWT
verifier, Redis cache, RabbitMQ, TypeORM repo/mapper, exception filter, guard).
Coverage is enforced at ≥70% (global thresholds in `package.json`); the suite
currently reports ~96% statements / ~90% branches.

## Logging

Structured JSON logs via `nestjs-pino`. Every request is correlated by a
`traceId` (`x-request-id`, generated if absent); `authorization` and `cookie`
headers are redacted. The application layer logs through a `LoggerPort`
(adapter `NestLoggerAdapter`), so use cases never import the framework logger.
