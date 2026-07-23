# auth-service

Identity & Access bounded context: credential registration, login, JWT
issuance/validation, token refresh and revocation. Built with NestJS +
TypeScript following Clean Architecture (see `docs/01-arquitectura.md`).

## Architecture

Dependencies point inward (`interface → application → domain`). Frameworks
(NestJS, TypeORM, amqplib, ioredis) live only in `infrastructure`/`interface`.

```
src/
  domain/          # entities, value objects, domain events, errors (pure TS)
  application/     # use cases + ports (interfaces)
  infrastructure/  # TypeORM repo, JWT signer, argon2, Redis, RabbitMQ, config
  interface/       # REST controllers, DTOs, guards, exception filter, mappers
  app.module.ts    # composition root (binds ports -> adapters)
  main.ts          # bootstrap
```

The application layer defines **ports** (`CredentialRepository`,
`PasswordHasher`, `TokenSigner`, `TokenDenylist`, `RefreshTokenStore`,
`EventPublisher`, ...) that infrastructure adapters implement, so the domain and
use cases never depend on a concrete framework or library.

## Persistence & infrastructure

- **PostgreSQL** (schema `auth`, table `credentials`) via TypeORM. Schema
  auto-sync is enabled for local development and disabled when
  `NODE_ENV=production` (migrations would be used there).
- **Redis** for the JWT denylist (`auth:denylist:<jti>`) and the valid
  refresh-token set (`auth:refresh:<jti>`). Entries carry a TTL equal to the
  token's remaining lifetime, so they self-expire.
- **RabbitMQ** topic exchange `domain.events` for publishing domain events
  (persistent messages + publisher confirms).

## Endpoints

Business routes are served under the `/api` prefix; `/health` stays at the root
for the container probe.

| Method | Path                | Auth              | Description |
|--------|---------------------|-------------------|-------------|
| POST   | `/api/auth/register`| public, rate-limited | Register credentials (email + password). Returns `202` with a uniform `{ status: 'accepted' }` (anti-enumeration). |
| POST   | `/api/auth/login`   | public, rate-limited | Authenticate; returns `{ accessToken, refreshToken, tokenType, expiresIn }`. |
| POST   | `/api/auth/refresh` | valid refresh token, rate-limited | Rotates the refresh token (reuse-detected) and returns a new token pair. |
| POST   | `/api/auth/logout`  | Bearer access token | Revokes the access token (and optional refresh token) via the Redis denylist. `204`. |
| GET    | `/health`           | public            | Liveness/readiness (`@nestjs/terminus`, pings Postgres and Redis). |

Input is validated with `class-validator` DTOs (whitelist + `forbidNonWhitelisted`),
the JSON body is capped at 16 KB, and errors are normalized by a central
exception filter into `{ statusCode, code, message, path, timestamp, traceId }`.

### Rate limiting

`/register`, `/login` and `/refresh` are throttled (`@nestjs/throttler`) to blunt
brute-force, credential stuffing and Argon2-hash DoS / account spam. Defaults:
`LOGIN_THROTTLE_LIMIT=5` requests per `LOGIN_THROTTLE_TTL=60` seconds. For a
multi-instance deployment this should be backed by the shared Redis store.

### Anti user-enumeration

- **Register** returns a uniform `202 { status: 'accepted' }` regardless of
  whether the email already exists (existence confirmation is deferred to an
  out-of-band flow). The duplicate path runs a dummy Argon2 verification so its
  timing matches a genuine registration.
- **Login** returns an identical `401 INVALID_CREDENTIALS` for both an unknown
  email and a wrong password, and runs a dummy Argon2 verification when the
  account does not exist so the two cases are indistinguishable by timing.

### Refresh-token rotation & reuse detection

Refresh tokens are single-use. On refresh the presented jti is claimed
**atomically** in Redis (`GETDEL`), so two concurrent refreshes cannot both
rotate. If a token that passed the signature/denylist checks is already gone
from the store, it is treated as reuse of an already-rotated token and the
entire refresh-token family for that subject is revoked
(`auth:refresh:user:<userId>` set).

## Events published

Topic exchange `domain.events`, envelope per architecture doc section 3.2
(`eventId`, `eventType`, `occurredAt`, `producer`, `version`, `actor`,
`payload`, `traceId`). Payloads mask the email and never contain secrets.

| Routing key              | Trigger                        |
|--------------------------|--------------------------------|
| `auth.login.succeeded`   | Successful login               |
| `auth.login.failed`      | Invalid credentials (`unknown_email` / `bad_password`) |
| `auth.token.refreshed`   | Refresh-token rotation         |
| `auth.credential.registered` | Credentials created; provisions the profile in user-service. Payload `{ userId, email }` where `userId` equals the JWT `sub`. |

Event publication is best-effort and off the critical path: if the broker is
unavailable the authentication result is still returned.

> `auth.credential.registered` is an integration/provisioning event: unlike the
> audit payloads it carries the email in clear because user-service needs it to
> seed the profile (display name derived from the local part). It is only emitted
> on a genuine registration (never on the duplicate path).

## Roles in the JWT

After validating credentials, login and refresh resolve the user's roles from
role-service via its internal endpoint (`GET /internal/users/:userId/roles`,
authenticated with `INTERNAL_API_KEY`) and embed the role names in the `roles`
claim. The call has a short timeout (`ROLE_SERVICE_TIMEOUT_MS`); if role-service
is unreachable the token is still issued with `roles: []` and a warning is
logged (authentication is never blocked). Because roles are resolved at issuance
time, a role change is reflected on the **next login/refresh** (stateless JWT).

## JWT: HS256 (dev) → RS256/JWKS (target) decision

The provided `.env.example` ships a single symmetric `JWT_SECRET`, so the
current signer uses **HS256** (`infrastructure/security/jwt-token-signer.ts`).
The architecture's target design (doc 5.1) is **RS256 + JWKS**, where each
service validates tokens locally with the public key.

Signing is hidden behind the `TokenSigner` port, and `JwtTokenSigner` already:

- selects signing/verification keys per algorithm (HMAC secret vs RSA key pair),
- emits a `kid` header to support key rotation / a future JWKS endpoint,
- validates `iss` / `aud` / `exp` on verification.

Migrating to RS256 therefore requires only providing `JWT_PRIVATE_KEY` /
`JWT_PUBLIC_KEY`, setting `JWT_ALG=RS256`, and exposing
`GET /.well-known/jwks.json`. No use case or controller changes are needed.

In HS256 mode the service **fails closed at startup** if `JWT_SECRET` is missing
or shorter than 32 bytes (256-bit, matching HMAC-SHA256), to avoid issuing
forgeable tokens. Generate a strong secret with:

```bash
openssl rand -base64 48
```

## Configuration

Read from environment (no secrets hardcoded). Consumed keys:

| Variable | Default | Notes |
|----------|---------|-------|
| `PORT` | `3000` | Internal HTTP port |
| `POSTGRES_HOST` / `POSTGRES_PORT` / `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | localhost:5432/app/usersystem | PostgreSQL |
| `REDIS_HOST` / `REDIS_PORT` | localhost:6379 | Redis |
| `RABBITMQ_URL` | `amqp://guest:guest@localhost:5672` | RabbitMQ |
| `JWT_SECRET` | — | HS256 secret (required in dev) |
| `JWT_EXPIRES_IN` | `3600s` | Access-token lifetime |
| `JWT_REFRESH_EXPIRES_IN` | `7d` | Refresh-token lifetime (optional) |
| `JWT_ALG` | `HS256` | `HS256` or `RS256` (optional) |
| `JWT_ISSUER` / `JWT_AUDIENCE` | `auth-service` / `usersystem` | Token claims (optional) |
| `LOGIN_THROTTLE_TTL` / `LOGIN_THROTTLE_LIMIT` | `60` / `5` | Rate limit (optional) |
| `ROLE_SERVICE_URL` | `http://role-service:3000` | Base URL used to resolve roles for the JWT |
| `INTERNAL_API_KEY` | — | Shared secret sent as `x-internal-api-key` to role-service |
| `ROLE_SERVICE_TIMEOUT_MS` | `2000` | Timeout for the role-resolution call (fallback: empty roles) |

## Running

### With Docker Compose (from the repository root)

```bash
cp .env.example .env    # fill in the values
docker compose up --build auth-service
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

Unit tests prioritize the domain and use cases (register, login, refresh,
logout, token validation) plus adapters (JWT signer, argon2, Redis, RabbitMQ,
exception filter, guard). Coverage is enforced at ≥70% (global thresholds in
`package.json`); the suite currently reports ~96% statements / ~85% branches.

## Logging

Structured JSON logs via `nestjs-pino`. Every request is correlated by a
`traceId` (`x-request-id`, generated if absent); `authorization`, `cookie`,
`password` and `refreshToken` fields are redacted. The application layer logs
through a `LoggerPort` (adapter `NestLoggerAdapter`), so use cases never import
the framework logger.

## Dependency audit

`npm audit fix` (non-breaking) has been applied and resolves nothing further:
every remaining advisory only has a fix behind `npm audit fix --force`, which
would perform breaking major upgrades. These are left as **pending upgrades**
(not forced):

- `@nestjs/*` 10 → 11 (pulls the transitive `file-type`, `lodash`, `multer`,
  `body-parser`/`express`/`qs` advisories via the Nest 10 dependency tree). The
  service does not use `multer` (no file uploads).
- `uuid` → 14. The advisory (GHSA-w5hq-g745-h8pq) only affects v3/v5/v6 when a
  `buf` argument is supplied; this service uses `uuid.v4()` without `buf`, so it
  is not exploitable here.

Migrating to the Nest 11 line is tracked as follow-up work; it is orthogonal to
the auth logic and should be done across all services together.
