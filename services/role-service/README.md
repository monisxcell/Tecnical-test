# role-service

Authorization bounded context: roles, permissions and user-role assignments,
with domain events. Built with NestJS + TypeScript following Clean Architecture
(see `docs/01-arquitectura.md`).

## Architecture

Dependencies point inward (`interface → application → domain`). Frameworks
(NestJS, TypeORM, amqplib, ioredis) live only in `infrastructure`/`interface`;
the application layer is 100% framework-free (use cases are plain TS classes
wired via factories in `app.module.ts`).

```
src/
  domain/          # Role aggregate, UserRoleAssignment, value objects, events, errors (pure TS)
  application/     # use cases + ports (interfaces)
  infrastructure/  # TypeORM repos, Redis cache, RabbitMQ, JWT verifier, config
  interface/       # REST controllers, DTOs, guards, exception filter, mappers
  app.module.ts    # composition root (binds ports -> adapters)
  main.ts          # bootstrap
```

The application layer defines **ports** (`RoleRepository`,
`AssignmentRepository`, `UserRolesCache`, `EventPublisher`, `TokenVerifier`,
`LoggerPort`, ...) that infrastructure adapters implement, so the domain and use
cases never depend on a concrete framework or library.

### Domain model

- **Role** aggregate: `id`, unique `name` (`RoleName` VO, slug-like), optional
  `description` (`RoleDescription` VO) and a de-duplicated set of `Permission`
  value objects drawn from a **closed catalog** (`user:read`, `user:write`,
  `user:delete`, `role:read`, `role:write`, `role:assign`, `audit:read`).
- **UserRoleAssignment** entity: the many-to-many link between a `userId`
  (`UserId` VO, UUID) and a `roleId`. The `(userId, roleId)` pair is unique.

Invariants (uniqueness of role name, permission catalog membership, no duplicate
assignment, no deleting a role still in use) are enforced in the domain / use
cases and surfaced as typed domain errors.

## Persistence & infrastructure

- **PostgreSQL** (schema `role`, tables `roles` and `user_role_assignments`) via
  TypeORM. This schema is kept strictly separate from the `auth`/`user` tables
  that share the same physical instance; no cross-schema joins are performed
  (architecture doc 4.1). Schema auto-sync is on for local dev and off when
  `NODE_ENV=production` (migrations would be used there).
- **Redis** for cache-aside of a user's assigned role set
  (`role:user-roles:<userId>`, TTL `ROLE_CACHE_TTL`). This is the hot read path
  for authorization. Assign/revoke invalidate the entry (directed invalidation,
  architecture doc 5.5). Cache access is best-effort: a Redis failure degrades
  to PostgreSQL and never fails a request.
- **RabbitMQ** topic exchange `domain.events` for publishing domain events
  (persistent messages + publisher confirms).

## Endpoints

Business routes are served under the `/api` prefix; `/health` stays at the root
for the container probe. Every `/api/*` route requires a valid Bearer access
token issued by auth-service (`JwtAuthGuard`). Management operations
additionally require an administrative role (`AdminGuard`, configurable via
`ROLE_ADMIN_ROLES`).

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST   | `/api/roles` | Bearer + admin, rate-limited | Create a role (`name`, optional `description`, `permissions[]`). `201`. |
| GET    | `/api/roles` | Bearer | List roles, paginated (`page`, `pageSize`). |
| GET    | `/api/roles/:id` | Bearer | Get a role by id. `404` if not found. |
| PATCH  | `/api/roles/:id` | Bearer + admin, rate-limited | Update `description` and/or `permissions`. |
| DELETE | `/api/roles/:id` | Bearer + admin, rate-limited | Delete a role (rejected `409` if still assigned). |
| GET    | `/api/users/:userId/roles` | Bearer + admin | List the roles assigned to a user (cache-aside). |
| POST   | `/api/users/:userId/roles/:roleId` | Bearer + admin, rate-limited | Assign a role to a user. `201`. |
| DELETE | `/api/users/:userId/roles/:roleId` | Bearer + admin, rate-limited | Revoke a role from a user. |
| GET    | `/internal/users/:userId/roles` | `x-internal-api-key` (service-to-service) | Returns the user's role **names** `{ userId, roles: string[] }`. Not under `/api`, never routed through the gateway. |
| GET    | `/health` | public | Liveness/readiness (`@nestjs/terminus`, pings Postgres and Redis). |

### Internal service-to-service endpoint

`GET /internal/users/:userId/roles` exists so **auth-service** can resolve a
user's roles while issuing a JWT — before any admin exists, which the admin-only
`GET /api/users/:userId/roles` cannot serve (first-admin problem). It is
protected by the `InternalApiKeyGuard`:

- shared secret `INTERNAL_API_KEY`, presented in the `x-internal-api-key` header;
- compared in **constant time** (`crypto.timingSafeEqual`);
- **fail-closed**: if `INTERNAL_API_KEY` is unset the endpoint rejects every
  request (feature disabled), and any length/value mismatch returns `401`.

It reuses the cache-aside `ListUserRoles` read path and returns only the role
names. It is deliberately kept off the `/api` global prefix so it is not exposed
through the gateway.

Input is validated with `class-validator` DTOs (whitelist +
`forbidNonWhitelisted`), the JSON body is capped at 16 KB, path ids must be
UUID v4, and errors are normalized by a central exception filter into
`{ statusCode, code, message, path, timestamp, traceId }`.

### Role view shape

```json
{
  "id": "uuid",
  "name": "editor",
  "description": "Content editors",
  "permissions": ["user:read", "user:write"],
  "createdAt": "2026-07-21T10:00:00.000Z",
  "updatedAt": "2026-07-21T10:00:00.000Z"
}
```

### Authorization & rate limiting

Role-management operations (create/update/delete role, assign/revoke, and
listing another user's roles) require the caller's JWT `roles` claim to contain
one of the configured administrative roles (`ROLE_ADMIN_ROLES`, default
`admin`). Reads of the role catalog are available to any authenticated caller.
Mutations are throttled (`@nestjs/throttler`, default `ROLE_THROTTLE_LIMIT=20`
per `ROLE_THROTTLE_TTL=60`s); in a multi-instance deployment this should be
backed by the shared Redis store.

## Events published

Topic exchange `domain.events`, envelope per architecture doc section 3.2
(`eventId`, `eventType`, `occurredAt`, `producer`, `version`, `actor`,
`payload`, `traceId`). No secrets are carried.

| Routing key      | Trigger | Payload |
|------------------|---------|---------|
| `role.assigned`  | Role assigned to a user | `{ userId, roleId, roleName }` |
| `role.revoked`   | Role revoked from a user | `{ userId, roleId, roleName }` |
| `role.created`   | Role created | `{ roleId, name, permissions }` |
| `role.updated`   | Role description/permissions changed | `{ roleId, name, changed: string[] }` |
| `role.deleted`   | Role deleted | `{ roleId, name }` |

`role.assigned` and `role.revoked` are the mandatory events from the audit
catalog (architecture doc 3.3); the `role.created/updated/deleted` events are
emitted additionally so the audit trail also covers the role catalog itself.
Event publication is best-effort and off the critical path: if the broker is
unavailable the operation still succeeds and the failure is logged.

## Relationship with auth-service and the JWT `roles` claim

role-service is the **source of truth** for role assignments (architecture doc
5.2). auth-service reads a user's assignments to populate the `roles` claim of
the access token it issues; role-service, in turn, validates that same claim to
authorize management operations. Because JWTs are stateless, a newly assigned or
revoked role is reflected in the caller's authorization on the **next token**
issued (or refreshed) after the change — the `role.assigned`/`role.revoked`
events let interested parties (auth-service cache, audit) react in the meantime.
There is no synchronous or DB-level coupling between the contexts: the two
services share only the user identifier (a UUID) and the event contract.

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

Migrating to the target RS256 + JWKS design requires only providing
`JWT_PUBLIC_KEY` and setting `JWT_ALG=RS256`; the guards and use cases depend
solely on the port and are unaffected. In HS256 mode the service **fails closed
at startup** if `JWT_SECRET` is missing or shorter than 32 bytes.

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
| `ROLE_ADMIN_ROLES` | `admin` | Comma-separated roles allowed to manage roles |
| `ROLE_CACHE_TTL` | `120` | User-roles cache TTL (seconds) |
| `ROLE_THROTTLE_TTL` / `ROLE_THROTTLE_LIMIT` | `60` / `20` | Mutation rate limit |
| `INTERNAL_API_KEY` | — | Shared secret for `GET /internal/users/:userId/roles` (fail-closed when unset) |

## Running

### With Docker Compose (from the repository root)

```bash
cp .env.example .env    # fill in the values
docker compose up --build role-service
```

The service depends on healthy `postgres`, `redis` and `rabbitmq`.

### Locally

```bash
npm install
npm run start:dev
```

## Tests

```bash
npm test -- --coverage
```

Unit tests prioritize the domain (Role aggregate, value objects, permission
catalog) and use cases (create/list/get/update/delete role, assign/revoke, list
user roles, token verification) plus adapters (JWT verifier, Redis cache,
RabbitMQ, TypeORM repos/mappers, exception filter, guards). Coverage is enforced
at ≥70% (global thresholds in `package.json`); the suite currently reports
~97% statements / ~89% branches.

## Logging

Structured JSON logs via `nestjs-pino`. Every request is correlated by a
`traceId` (`x-request-id`, generated if absent); `authorization` and `cookie`
headers are redacted. The application layer logs through a `LoggerPort`
(adapter `NestLoggerAdapter`), so use cases never import the framework logger.
