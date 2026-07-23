# gateway (API Gateway / BFF)

Single edge entry point for the SPA. It is a **thin BFF with no business logic**:
it routes REST traffic to the domain services, validates the JWT at the edge,
applies Redis-backed rate limiting and per-service circuit breaking, and exposes
a small set of aggregated views. It owns no domain database (only Redis, for the
shared rate limiter). See `docs/01-arquitectura.md` sections 2.4 and 5.

Published on host port **8080** → internal **3000**. The front-end talks only to
the gateway.

## Exposed routes and downstream mapping

Everything under `/api/*` is reverse-proxied. The target service is resolved from
the path (first matching rule wins):

| Path pattern                       | Downstream    | Env var             |
|------------------------------------|---------------|---------------------|
| `/api/auth/*`                      | auth-service  | `AUTH_SERVICE_URL`  |
| `/api/users/:id/roles*`            | role-service  | `ROLE_SERVICE_URL`  |
| `/api/users*`                      | user-service  | `USER_SERVICE_URL`  |
| `/api/roles*`                      | role-service  | `ROLE_SERVICE_URL`  |
| `/api/audit*`                      | audit-service | `AUDIT_SERVICE_URL` |
| `/api/ai*`                         | ai-service    | `AI_SERVICE_URL`    |
| `/api/bff/*`                       | gateway (local aggregation) | — |
| `/health`                          | gateway (readiness)         | — |

Notes:
- The specific `users/:id/roles` rule precedes the generic `users` rule because
  both user-service and role-service expose paths under `/api/users`.
- Defaults are `http://<service>:3000` (the compose internal network).
- **ai-service** does not exist yet: its route is configured and the proxy is
  tolerant to it being down (timeout + circuit breaker), so the gateway starts
  and serves the rest normally.
- The original path (including query string) is preserved when forwarding;
  downstream services already mount their controllers under `/api`.

### Edge authentication (coarse)

Public routes pass without a token: `POST /api/auth/login`, `POST /api/auth/register`,
`POST /api/auth/refresh`, `GET /api/auth/.well-known/jwks.json`, `GET /health`,
and CORS preflight (`OPTIONS`). Every other route requires a valid
`Authorization: Bearer <access token>`. Verification is local (HS256 in dev via
the shared `JWT_SECRET`; algorithm pinned, `iss`/`aud`/`exp` enforced, `alg:none`
rejected, fail-closed) and mirrors the distributed validation every service does.
Fine-grained authorization (admin / ownership) stays in the downstream services;
the gateway does not duplicate it. The `Authorization` header and an
`x-request-id` correlation id are propagated to every downstream call.

The public check, the routing decision and the forward all derive from a single
**normalized path** (query/fragment dropped, percent-decoded once, duplicate
slashes collapsed, trailing slash removed) so the edge guard and the proxy can
never disagree on which service a request targets.

### Header hygiene toward downstream

Inbound `x-forwarded-*` and `x-real-ip` headers are **stripped** and re-set from
the single client IP the gateway verified via `trust proxy`, so a client cannot
spoof its source address toward downstream auditing or rate limiting.
Correlation ids are minted at the edge (the gateway is the trust boundary): a
client-supplied `x-request-id` is never honored. Responses are relayed
transparently, including **all** `Set-Cookie` values individually (e.g. an
httpOnly refresh-token cookie), plus `ETag`, caching, language and common
pagination headers.

### Aggregated BFF endpoint

`GET /api/bff/users/:id` — combines the profile from user-service
(`GET /api/users/:id`) with the roles from role-service
(`GET /api/users/:id/roles`) in a single response. Tolerates partial failure: the
profile is mandatory (a missing user → 404, an unreachable user-service → 503),
while roles are best-effort — if role-service is down the view is returned with
`roles: null`, `degraded: true` and a `warnings` note instead of failing.

## Resilience toward downstream

- **Timeouts**: every outbound call has a hard budget (`GATEWAY_HTTP_TIMEOUT_MS`,
  default 5s) enforced with `AbortController`.
- **Retries**: bounded exponential backoff (`GATEWAY_HTTP_RETRIES` /
  `GATEWAY_HTTP_RETRY_BACKOFF_MS`) **only** for idempotent methods (GET/HEAD).
  Mutations are never retried.
- **Circuit breaker**: one [opossum](https://github.com/nodeshift/opossum)
  breaker per downstream service (bulkhead isolation). When a service fails
  repeatedly the breaker opens and the gateway fails fast with a controlled
  `503` instead of hanging; retries are skipped while the circuit is open.
  Tunable via `GATEWAY_BREAKER_*`.
- **Sick-but-alive downstream**: configured server-error statuses
  (`GATEWAY_RETRYABLE_STATUSES`, default `502,503,504`) are treated as a failure
  — they trigger idempotent retries and count toward the breaker — so a service
  that returns constant 5xx still trips fail-fast protection. A `4xx` (a healthy
  service rejecting the request) is relayed unchanged and never opens a breaker.
- Transport faults are normalized to controlled responses: `504` on timeout,
  `503` when unavailable / circuit open.

## Rate limiting (Redis-backed)

Edge rate limiting uses `@nestjs/throttler` with a **Redis** storage
(`INCR` + `PEXPIRE`) so the limit is **shared across gateway replicas** rather
than per-process. On breach it responds `429` with a `Retry-After` header. Uses
`REDIS_HOST` / `REDIS_PORT`. Three buckets:

- **default** — `GATEWAY_THROTTLE_TTL` / `GATEWAY_THROTTLE_LIMIT` (all routes).
- **auth** — stricter, scoped to `/api/auth/*`
  (`GATEWAY_AUTH_THROTTLE_TTL` / `GATEWAY_AUTH_THROTTLE_LIMIT`) to slow brute
  force / credential stuffing.
- **ai** — stricter, scoped to `/api/ai/*`
  (`GATEWAY_AI_THROTTLE_TTL` / `GATEWAY_AI_THROTTLE_LIMIT`) for the costly
  endpoints.

The tracker keys on the **IP the gateway verified** (`req.ip`), not on a
client-controlled forwarding header. **Deployment assumption**: the gateway sits
behind exactly the proxy configured by `trust proxy` (a single hop in `main.ts`);
under that assumption extra `X-Forwarded-For` entries a client sends are ignored,
so rotating `X-Forwarded-For` cannot mint a fresh counter and evade the limit.
With no proxy present it falls back to the raw TCP peer address.

## Health

`GET /health` (Terminus) reflects the gateway's own readiness — only Redis (the
rate-limit store). Downstream services are intentionally excluded so the gateway
stays up and degrades individual routes rather than reporting itself unhealthy
when a downstream (e.g. ai-service) is down.

## Clean architecture

```
src/
  domain/          # gateway errors (framework-free)
  application/     # ports + use cases (proxy, aggregate, verify token) — no framework
  infrastructure/  # config, pino logger adapter, JWT verifier, fetch client,
                   # opossum breaker, Redis client + throttler storage, health
  interface/http/  # controllers (proxy, bff, health), edge guard, filter,
                   # routing table, header/context helpers
```

Dependencies point inward; the application layer is wired in `app.module.ts` via
factories so it stays free of NestJS.

## Configuration

All configuration is via environment variables (no secrets hardcoded) — see the
`gateway` block in the root `.env.example`. Key vars: `*_SERVICE_URL`,
`CORS_ORIGIN`, `GATEWAY_THROTTLE_*`, `GATEWAY_HTTP_*`, `GATEWAY_BREAKER_*`,
`REDIS_HOST`/`REDIS_PORT`, and the shared `JWT_*`.

## Run and test

```bash
# Whole system (from repo root)
docker compose up --build gateway

# Local development
npm install
npm run start:dev

# Tests + coverage (threshold 70% enforced in package.json)
npm test -- --coverage
```

The gateway is reachable at `http://localhost:8080` once the stack is up.
