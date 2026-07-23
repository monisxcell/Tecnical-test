# audit-service

Bounded context de **Auditoría** (arquitectura, secciones 4.1 y 4.3). Registra de
forma **inmutable y append-only** cada hecho de dominio del sistema y expone una
API **de solo lectura** para consultar el historial.

A diferencia de los demás servicios, **no tiene CRUD de escritura HTTP**: los
registros solo entran por el consumidor de RabbitMQ. Es el ejemplo canónico de
**CQRS** del sistema:

- **Command side** — consumidor de eventos: normaliza cada evento a un documento
  de auditoría y lo persiste en MongoDB (idempotente).
- **Query side** — API REST paginada y filtrable sobre el historial, protegida
  por JWT + rol de auditor/admin.

## Arquitectura (Clean Architecture / DDD)

Dependencias siempre hacia el dominio; frameworks confinados a `infrastructure`
e `interface`.

```
src/
  domain/          # AuditRecord (entidad inmutable), errores, contrato de evento
  application/     # casos de uso (puro TS, sin @nestjs) + puertos
  infrastructure/  # Mongoose, consumidor amqplib, config, JWT, health, logging
  interface/       # controllers REST, guards, filtro de errores, DTOs
```

La capa `application/` es **100% libre de framework**; el wiring de dependencias
se hace en `app.module.ts` con `useFactory`/`inject` sobre símbolos de puerto.

## Eventos que consume

Liga la cola durable `audit.events` con binding `#` al topic exchange
`domain.events`, por lo que recibe **todos** los eventos de dominio del sistema
(arquitectura 1.2 y 3.3):

| Productor    | Routing keys                                                             |
|--------------|--------------------------------------------------------------------------|
| auth-service | `auth.login.succeeded`, `auth.login.failed`, `auth.token.refreshed`      |
| user-service | `user.registered`, `user.updated`, `user.deleted`                        |
| role-service | `role.assigned`, `role.revoked`, `role.created`, `role.updated`, `role.deleted` |

Se consume el **envelope estándar** (sección 3.2):

```json
{
  "eventId": "uuid-v4",
  "eventType": "user.registered",
  "occurredAt": "2026-07-21T10:15:30.000Z",
  "producer": "user-service",
  "version": 1,
  "actor": { "userId": "uuid | null", "ip": "203.0.113.10" },
  "payload": { "userId": "uuid", "email": "hash-o-enmascarado" },
  "traceId": "para correlación distribuida"
}
```

## Esquema del documento de auditoría (MongoDB)

Colección `audit_records`. Documento normalizado desde el envelope:

| Campo         | Tipo            | Notas                                                        |
|---------------|-----------------|-------------------------------------------------------------|
| `eventId`     | string          | **Índice único** — base de la idempotencia (dedup).         |
| `eventType`   | string          | Indexado. Routing key del evento.                           |
| `occurredAt`  | Date            | Cuándo ocurrió el hecho en el productor.                    |
| `recordedAt`  | Date            | Indexado. Cuándo se ingirió (reloj del servicio).           |
| `producer`    | string          | Indexado. Servicio emisor.                                  |
| `version`     | number          | Versionado del evento (evolución de esquema).               |
| `actorUserId` | string \| null  | Indexado. Quién originó el hecho.                           |
| `actorIp`     | string \| null  | IP del actor.                                               |
| `payload`     | objeto libre    | Qué cambió; sin secretos en claro.                          |
| `traceId`     | string \| null  | Correlación distribuida.                                    |

El esquema es `strict: 'throw'` y el servicio nunca actualiza ni borra
documentos (append-only).

## Idempotencia (consumo *at-least-once*)

RabbitMQ entrega *at-least-once*: un mismo evento puede llegar duplicado. El
índice único sobre `eventId` garantiza que un reintento choque con la
restricción; el repositorio traduce el error de clave duplicada (`11000`) a
`{ deduplicated: true }`. El consumidor entonces **hace ack sin duplicar** el
registro (arquitectura 5.4).

## DLQ y reintentos con backoff

Topología declarada por el consumidor:

- `domain.events` — topic exchange (durable) donde publican los productores.
- `audit.events` — cola principal, binding `#`, con `x-dead-letter-exchange`
  hacia `audit.events.dlx`.
- `audit.events.dlx` — exchange fanout (durable) de dead-letter.
- `audit.events.dlq` — cola durable ligada al DLX; hogar terminal de mensajes
  fallidos, sin bloquear la cola principal ni perder datos. Longitud acotada
  (`x-max-length`, `AUDIT_DLQ_MAX_LENGTH`) para que los "poison messages" no se
  acumulen sin límite.
- `audit.events.retry` — cola de reintento; los mensajes llevan un TTL por
  mensaje (backoff exponencial) y, al expirar, hacen dead-letter de vuelta a la
  cola principal vía el default exchange.

Política de decisión por mensaje (pura y testeada con fakes):

- mensaje que supera `AUDIT_MAX_MESSAGE_BYTES` → **DLQ** (guardia anti-DoS, antes
  de parsear/persistir; el límite HTTP de 16kb no aplica a la ruta AMQP);
- cuerpo no parseable o envelope inválido → **DLQ** (mensaje veneno, permanente);
- ingesta correcta (incluye duplicados idempotentes) → **ack**;
- fallo transitorio (p. ej. Mongo caído) con reintentos disponibles → se
  republica a la cola de retry con `x-retry-count` incrementado y backoff
  `base · 2^(intento-1)`;
- fallo transitorio con reintentos agotados → **DLQ**.

**Publisher confirms (sin pérdida de eventos, doc 5.4):** el consumidor usa un
*confirm channel*. En la rama de reintento se **espera la confirmación del
broker** de que la copia de retry quedó encolada de forma durable **antes** de
ackear el mensaje original. Si el broker no confirma, el original se *requeue*
(en vez de ackearse) para redelivery, de modo que el evento nunca se pierde. La
espera del confirm también absorbe *backpressure* cuando el buffer local se llena
(`sendToQueue` devuelve `false`).

El `x-retry-count` entrante se **acota a `AUDIT_MAX_RETRIES`**, para que un
publisher no pueda inflar el presupuesto de reintentos con un header forjado.

Colas y mensajes son **durables**; `prefetch` configurable habilita *competing
consumers* para absorber picos (arquitectura 5.5).

**Trade-off conocido (head-of-line blocking):** la cola única de retry usa TTL
por-mensaje. Como RabbitMQ solo purga por expiración desde la **cabeza** de la
cola, un mensaje con backoff largo por delante de otros con backoff corto puede
retrasar la expiración de estos últimos. Se acepta a cambio de la simplicidad de
una sola cola de retry; el patrón alternativo (colas por-nivel de backoff) se
documenta como evolución futura y no se implementa aquí.

## Endpoints de consulta (CQRS query side)

Todos bajo `/api`, protegidos con **JWT válido** + **rol de auditor/admin**
(`AUDIT_READER_ROLES`, default `admin`) y rate limiting.

| Método | Ruta                | Descripción                                                              |
|--------|---------------------|-------------------------------------------------------------------------|
| GET    | `/api/audit`        | Listado paginado con filtros: `eventType`, `producer`, `actorUserId`, `from`, `to`, `page`, `pageSize`. |
| GET    | `/api/audit/:eventId` | Detalle de un registro por `eventId` (404 si no existe).              |
| GET    | `/health`           | Readiness de MongoDB + consumidor RabbitMQ (sonda del compose).         |

Ejemplo:

```bash
curl -H "Authorization: Bearer <access-token>" \
  "http://localhost:3000/api/audit?eventType=user.registered&producer=user-service&page=1&pageSize=20&from=2026-07-01T00:00:00.000Z"
```

## Configuración (variables de entorno)

Sin secretos hardcodeados; todo vía env (ver `.env.example` raíz).

| Variable                 | Default                              | Descripción                                  |
|--------------------------|--------------------------------------|----------------------------------------------|
| `MONGO_URI`              | `mongodb://localhost:27017/audit`    | Conexión a MongoDB.                          |
| `RABBITMQ_URL`           | `amqp://guest:guest@localhost:5672`  | Conexión a RabbitMQ.                         |
| `AUDIT_READER_ROLES`     | `admin`                              | Roles del JWT autorizados a leer el historial.|
| `AUDIT_MAX_RETRIES`      | `5`                                  | Reintentos antes de DLQ (también acota `x-retry-count`).|
| `AUDIT_RETRY_BACKOFF_MS` | `1000`                               | Backoff base (ms); exponencial por intento.  |
| `AUDIT_PREFETCH`         | `10`                                 | Mensajes sin ack por consumidor.             |
| `AUDIT_MAX_MESSAGE_BYTES`| `65536`                              | Tamaño máx. de un mensaje AMQP; mayor → DLQ (anti-DoS).|
| `AUDIT_MAX_PAYLOAD_DEPTH`| `8`                                  | Profundidad máx. del payload; niveles más profundos se truncan.|
| `AUDIT_DLQ_MAX_LENGTH`   | `10000`                              | Longitud máx. de la DLQ (anti-acumulación).  |
| `AUDIT_THROTTLE_TTL` / `AUDIT_THROTTLE_LIMIT` | `60` / `60`     | Rate limiting de la API de consulta.         |
| `JWT_ALG` / `JWT_SECRET` / `JWT_ISSUER` / `JWT_AUDIENCE` | HS256 dev    | Validación distribuida del JWT (doc 5.1).    |

## Seguridad

- Validación local del JWT (HS256 en dev, algoritmo fijado, `iss`/`aud`/`exp`
  verificados, rechaza refresh y `alg: none`). Migrable a RS256/JWKS sin tocar
  guards ni casos de uso.
- Guards *fail-closed*: sin token verificado o sin rol de lectura → denegado.
- `ValidationPipe` estricto (whitelist + rechazo de extras), límites de longitud
  en filtros y de tamaño de payload HTTP (OWASP), y límites de tamaño/profundidad
  en la ruta de eventos AMQP (anti-DoS).
- **Minimización de datos (doc 5.6):** defensa en profundidad sobre el payload de
  auditoría. Antes de persistir se **redactan** claves sensibles conocidas
  (`password`, `pwd`, `token`, `secret`, `authorization`, `apiKey`, `accessToken`,
  `refreshToken`, `ssn`, ...) a `"[REDACTED]"` de forma recursiva; la IP del actor
  se **enmascara** en las respuestas de consulta (se conserva solo el prefijo de
  red). audit-service es el punto de agregación de todos los eventos y no confía
  en que los productores hayan saneado sus payloads.
- Logging estructurado JSON (pino) con `traceId` por request.

## Cómo ejecutar

```bash
# Con el stack completo (desde la raíz):
docker compose up --build audit-service

# En local (requiere Mongo y RabbitMQ accesibles):
npm install
npm run start:dev
```

## Cómo testear

```bash
npm test              # unitarios
npm test -- --coverage
```

Cobertura priorizada: normalización evento→documento (dominio), idempotencia por
`eventId`, filtros/paginación de la query y decisión de ack/retry/DLQ del
consumidor (con fakes). El umbral de cobertura (≥70% en las cuatro métricas)
está fijado en `package.json`.
