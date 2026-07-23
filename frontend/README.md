# frontend (Angular + NGRX)

SPA for the user-management system. It consumes every backend capability through
the **API Gateway** (`/api/*`) — it never talks to the domain microservices
directly. State is managed with **NGRX** (store / actions / reducers / effects /
selectors); HTTP access goes through typed services and a JWT interceptor.

## Stack

- Angular 20 (standalone components, `@angular/build` esbuild pipeline).
- NGRX (`@ngrx/store`, `@ngrx/effects`, `@ngrx/store-devtools`).
- Reactive Forms with inline validation.
- Jest + `jest-preset-angular` for unit tests.
- Production image: multi-stage build served by nginx.

## Screens / flows

| Route | Access | Description |
|-------|--------|-------------|
| `/login` | public | Login and register (register hits `POST /api/auth/register`). |
| `/users` | admin | Paginated user list; create / view / edit / deactivate. |
| `/users/new` | admin | Create a profile (`POST /api/users`). |
| `/users/:id` | owner or admin | Aggregated detail via `GET /api/bff/users/:id`; admins manage role assignments. |
| `/users/:id/edit` | owner or admin | Update name / active (`PATCH /api/users/:id`). |
| `/roles` | admin | Role catalog (`GET /api/roles`). |

A non-admin user is redirected by the route guards to their own profile: the
navigation only shows "Mi perfil", and the users list / roles screens are not
reachable — mirroring the services' authorization model (admin sees everything;
a plain user can only read/update their own profile).

## Gateway integration

- `environment.apiUrl` is the gateway base.
  - **dev** (`environment.development.ts`): `http://localhost:8080` — the dev
    server calls the gateway directly (CORS origin `http://localhost:4200` is
    already allowed by the gateway).
  - **prod** (`environment.ts`): empty string — the SPA calls same-origin
    `/api/*` and nginx reverse-proxies those to `gateway:3000` on the compose
    `backend` network (see `nginx.conf`).
- The `authInterceptor` attaches `Authorization: Bearer <access token>` to every
  non-auth request. On a `401` for a protected call it performs a single
  `POST /api/auth/refresh`, replays the original request with the new token, and
  — if refresh fails — dispatches a logout. Concurrent 401s share one refresh.
- Errors from the gateway (`401 / 403 / 429 / 503 / 504` and normalized
  `{ message }` bodies) are turned into clear messages by
  `core/utils/http-error.ts`.

## NGRX store

Three feature slices wired in `src/app/store`:

- **auth** — session (`user`, `loading`, `error`, `initialized`). The access
  token is decoded client-side (`core/utils/jwt.ts`) to read `sub` and the
  `roles` claim; `isAdmin` is derived from `roles ∩ {admin}`. Effects handle
  login / register / logout, persist the token pair, and restore the session on
  app start (`provideAppInitializer`).
- **users** — list + pagination, selected (aggregated) user, and create / update
  / delete with `saving` / `saveError` / `actionMessage` feedback flags.
- **roles** — role catalog, the viewed user's roles, and assign / revoke (which
  re-fetch the user's roles on success).

Domain data lives only in the store; components read via selectors and render
loading (spinner / skeleton), error, and success states.

## Development

```bash
npm install
npm start          # ng serve on http://localhost:4200 (talks to gateway :8080)
```

Have the backend stack running first (from the repo root):

```bash
docker compose up --build gateway   # brings up auth/user/role + gateway
```

## Testing

```bash
npm test               # Jest unit tests
npm run test:coverage  # with coverage report
```

Covered: `auth` and `users` reducers/selectors, `roles` reducer/selectors, the
JWT decode util, the HTTP error mapper, the login/session effects (HTTP mocked),
the users effects, the route guard, and the JWT interceptor (bearer injection +
401 refresh-and-retry).

## Security notes

- Tokens are persisted in `localStorage` (`TokenStorageService`) so a reload
  keeps the session. To reduce the XSS-exfiltration surface this implies, the
  nginx image ships a strict **Content-Security-Policy** (`default-src 'self'`,
  `script-src 'self'`, `connect-src 'self'`, `frame-ancestors 'none'`) plus
  `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` and
  `Referrer-Policy: no-referrer` (see `nginx.conf`).
- **Future improvement (not implemented here):** move the **refresh token** out
  of JavaScript-readable storage into an `HttpOnly; Secure; SameSite=Strict`
  cookie issued by the gateway/auth-service, keeping only the short-lived access
  token in memory. This removes the refresh token from the XSS surface entirely.
  It is deliberately left as a note because it requires coordinated changes in
  `gateway` + `auth-service` (set-cookie on login/refresh, read cookie on
  refresh, CSRF protection for the cookie-based refresh call) — out of scope for
  the front-end alone.

## Build

```bash
npm run build          # production bundle into dist/frontend/browser
```

## Docker

Built and served by nginx (`Dockerfile`, `nginx.conf`). The service is wired
into the root `docker-compose.yml` as `frontend`, mapping host `4200` → container
`80` and depending on `gateway`:

```bash
docker compose up --build frontend   # then open http://localhost:4200
```
