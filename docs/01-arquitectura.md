# 01 — Arquitectura del Sistema de Gestión de Usuarios

Sistema de gestión de usuarios con autenticación, autorización, auditoría de accesos, gestión de roles y un módulo de IA/RAG. Construido sobre microservicios con **NestJS + TypeScript**, persistencia poliglota (**PostgreSQL**, **MongoDB**, **Redis**, **Qdrant**), mensajería asíncrona con **RabbitMQ** y un front-end **Angular + NGRX**. Todo el sistema es ejecutable localmente mediante un único `docker-compose` en la raíz.

Este documento cubre: (1) diagrama de arquitectura, (2) justificación técnica, (3) flujo de datos, (4) DDD y Clean Architecture, (5) seguridad y escalabilidad, y (6) esqueleto de `docker-compose`.

---

## 1. Diagrama de arquitectura

### 1.1 Vista general (servicios, DBs, mensajería e interacciones)

Interacciones **síncronas** (REST, línea sólida) y **asíncronas** (eventos RabbitMQ, línea punteada).

```mermaid
flowchart TB
    subgraph client["Cliente"]
        FE["Angular + NGRX<br/>(SPA)"]
    end

    subgraph edge["Capa de entrada"]
        GW["API Gateway / BFF<br/>(NestJS)"]
    end

    subgraph svc["Microservicios de dominio"]
        AUTH["auth-service<br/>(OAuth2/OIDC + JWT)"]
        USER["user-service"]
        ROLE["role-service"]
        AUDIT["audit-service"]
        AI["ai-service<br/>(RAG)"]
    end

    subgraph infra["Infraestructura de datos y mensajería"]
        PG[("PostgreSQL<br/>Auth / User / Role")]
        MONGO[("MongoDB<br/>Auditoría")]
        REDIS[("Redis<br/>Cache / JWKS / Rate limit")]
        MQ{{"RabbitMQ<br/>Exchanges + Colas + DLQ"}}
        QDRANT[("Qdrant<br/>Vectores / RAG")]
    end

    subgraph ext["Externo"]
        CLAUDE["Anthropic Claude API"]
    end

    %% Síncrono: cliente -> gateway
    FE -->|HTTPS REST| GW

    %% Síncrono: gateway -> servicios
    GW -->|REST| AUTH
    GW -->|REST| USER
    GW -->|REST| ROLE
    GW -->|REST| AI
    GW -->|REST solo lectura| AUDIT

    %% Validación distribuida de JWT
    GW -.->|GET /.well-known/jwks.json| AUTH
    USER -.->|verifica JWT con JWKS| AUTH
    ROLE -.->|verifica JWT con JWKS| AUTH
    AI -.->|verifica JWT con JWKS| AUTH

    %% Persistencia síncrona
    AUTH --> PG
    USER --> PG
    ROLE --> PG
    AUDIT --> MONGO
    AI --> QDRANT

    %% Cache
    AUTH --> REDIS
    GW --> REDIS

    %% Asíncrono: publicación de eventos de dominio
    AUTH -.->|publica eventos| MQ
    USER -.->|publica eventos| MQ
    ROLE -.->|publica eventos| MQ

    %% Asíncrono: consumo de eventos
    MQ -.->|consume eventos.*| AUDIT

    %% IA
    AI -->|prompt + contexto| CLAUDE
```

### 1.2 Topología de mensajería en RabbitMQ

Un **topic exchange** único (`domain.events`) con enrutamiento por `routing key` (`user.registered`, `auth.login.succeeded`, `role.assigned`, ...). El `audit-service` liga una cola durable a `#` (todos los eventos). Cada cola tiene su **Dead Letter Exchange (DLX)** para mensajes fallidos.

```mermaid
flowchart LR
    subgraph producers["Productores"]
        P1["auth-service"]
        P2["user-service"]
        P3["role-service"]
    end

    EX{{"Exchange topic<br/>domain.events"}}
    Q1["Cola<br/>audit.events<br/>(binding: #)"]
    C1["audit-service<br/>(consumidor)"]

    DLX{{"Exchange DLX<br/>domain.events.dlx"}}
    DLQ["Cola<br/>audit.events.dlq"]

    P1 -->|routing key| EX
    P2 -->|routing key| EX
    P3 -->|routing key| EX
    EX --> Q1
    Q1 --> C1

    Q1 -.->|nack / TTL agotado| DLX
    DLX --> DLQ
    DLQ -.->|reproceso manual/automático| C1
```

---

## 2. Justificación técnica (trade-offs concretos)

### 2.1 NestJS + TypeScript
- **Por qué**: Nest impone una estructura modular (módulos, providers, inyección de dependencias) que mapea de forma natural a Clean Architecture y facilita separar capas sin fricción. TypeScript aporta tipado estático sobre contratos de dominio y DTOs.
- **Trade-off aceptado**: menor rendimiento bruto que Go o Rust por servicio. Se acepta porque el cuello de botella real es I/O (DB, red, LLM), no CPU, y la homogeneidad de un solo lenguaje entre back y front (Angular/TS) reduce coste cognitivo y permite compartir tipos/DTOs.
- **Alternativa descartada**: Express puro (menos estructura, más boilerplate para DI y validación); Spring Boot (rompe la homogeneidad TS del stack).

### 2.2 Persistencia poliglota
- **PostgreSQL (Auth/User/Role)**: datos con relaciones fuertes (usuario-rol-permiso), invariantes transaccionales e integridad referencial. ACID es requisito, no lujo, para credenciales y asignación de roles. TypeORM da migraciones versionadas y mapeo declarativo.
- **MongoDB (auditoría)**: eventos de auditoría son documentos append-only, de esquema variable (payload distinto por tipo de evento) y alto volumen de escritura. Un modelo documental evita joins costosos y `ALTER TABLE` por cada nuevo tipo de evento. No se necesitan transacciones multi-documento aquí.
- **Redis (cache/JWKS/rate limit)**: latencia sub-milisegundo para cache de perfiles/roles, almacenamiento del set de JWKS, contadores de rate limiting (INCR + EXPIRE) y lista de revocación de tokens (denylist con TTL).
- **Qdrant (vectorial)**: búsqueda por similitud (ANN) sobre embeddings para RAG. Nativo para filtrado por payload + vector, más simple de operar localmente que pgvector a gran escala y con API HTTP/gRPC directa.
- **Trade-off aceptado**: 4 motores de datos aumentan la complejidad operativa. Se acepta porque cada carga tiene un perfil de acceso incompatible con las demás; forzar todo a un solo motor generaría o bien esquemas rígidos (todo en Postgres) o bien pérdida de garantías ACID (todo en Mongo).

### 2.3 RabbitMQ vs Kafka
- **Elegido RabbitMQ**. El caso de uso es **eventos de dominio** con enrutamiento flexible (topic exchange), consumo con ack/nack por mensaje, reintentos y DLQ nativa. El volumen esperado (eventos de auditoría de una gestión de usuarios) es moderado, no un firehose de telemetría.
- **Kafka descartado**: brilla en streaming de altísimo throughput, retención larga y re-lectura de log por offset. Aquí sería sobredimensionado: mayor complejidad operativa (ZooKeeper/KRaft, particiones, consumer groups), sin necesitar su modelo de log inmutable. RabbitMQ da DLQ y routing por tópico "out of the box" con mucho menos coste.
- **Trade-off aceptado**: menor throughput máximo y sin re-lectura histórica del log. Irrelevante para auditoría, que persiste el estado en MongoDB de forma definitiva.

### 2.4 API Gateway / BFF
- **Por qué**: un único punto de entrada para el SPA que agrega llamadas, traduce el modelo de dominio a un modelo orientado a la vista (BFF), centraliza CORS, rate limiting de borde y validación inicial del JWT. Evita que Angular conozca la topología interna de microservicios.
- **Trade-off**: introduce un salto de red adicional y un posible punto único de fallo. Se mitiga manteniéndolo delgado (sin lógica de negocio), escalable horizontalmente y con timeouts/circuit breaker hacia los servicios.

### 2.5 JWT con validación distribuida (JWKS)
- **Por qué**: cada servicio valida el token **localmente** con la clave pública (RS256), sin llamar a Auth en cada request. Esto elimina el acoplamiento síncrono y el cuello de botella de una validación centralizada.
- **Trade-off**: la revocación inmediata no es trivial con JWT stateless. Se resuelve con tokens de vida corta + denylist en Redis + refresh tokens (ver sección 5).

### 2.6 Anthropic Claude + Qdrant + embeddings locales (RAG)
- **Embeddings locales**: generar embeddings en el propio `ai-service` (modelo ligero, p.ej. sentence-transformers vía ONNX) evita coste y latencia de un proveedor externo de embeddings y mantiene los datos en local.
- **Claude para generación**: la síntesis final de la respuesta usa la API de Anthropic con el contexto recuperado de Qdrant.
- **Trade-off**: embeddings locales pueden tener menor calidad semántica que modelos SOTA propietarios; aceptable para el dominio acotado del sistema y compensado por privacidad y coste cero de indexación.

---

## 3. Flujo de datos

### 3.1 Principios de comunicación
- **Síncrono (REST)** para operaciones de lectura/escritura donde el cliente espera respuesta inmediata (login, CRUD de usuarios/roles, consulta RAG).
- **Asíncrono (eventos RabbitMQ)** para propagar hechos de dominio ya ocurridos (registro, login, asignación de rol) hacia consumidores desacoplados (auditoría). El emisor no espera ni depende del consumidor.
- **Regla**: la auditoría **nunca** está en el camino crítico de una operación. Si `audit-service` cae, el registro de usuario igual se completa; el evento queda en la cola durable hasta que el consumidor vuelva.

### 3.2 Ejemplo end-to-end: registro de usuario → evento → auditoría

```mermaid
sequenceDiagram
    autonumber
    participant FE as Angular (NGRX)
    participant GW as API Gateway/BFF
    participant USER as user-service
    participant PG as PostgreSQL
    participant MQ as RabbitMQ (domain.events)
    participant AUDIT as audit-service
    participant MONGO as MongoDB

    FE->>GW: POST /api/users (datos de registro)
    GW->>GW: Valida JWT (JWKS) + rate limit + DTO
    GW->>USER: POST /users
    USER->>USER: Regla de dominio: unicidad email, hash pwd
    USER->>PG: INSERT user (transacción)
    PG-->>USER: OK (id generado)
    USER-)MQ: publish routing key "user.registered"<br/>(evento de dominio)
    USER-->>GW: 201 Created (perfil sin datos sensibles)
    GW-->>FE: 201 Created
    Note over FE,GW: El cliente ya tiene respuesta; la auditoría sigue en paralelo

    MQ-)AUDIT: deliver "user.registered"
    AUDIT->>AUDIT: Normaliza a documento de auditoría
    AUDIT->>MONGO: INSERT audit_log
    MONGO-->>AUDIT: OK
    AUDIT-)MQ: ack

    alt Fallo al persistir en Mongo
        AUDIT-)MQ: nack (requeue con backoff)
        Note over MQ,AUDIT: Tras N reintentos -> DLQ (audit.events.dlq)
    end
```

**Estructura del evento de dominio (contrato estable entre servicios):**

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

Notas del contrato:
- `version` permite evolucionar el esquema sin romper consumidores (versionado de eventos).
- `traceId` se propaga desde el gateway para trazabilidad extremo a extremo.
- El payload evita datos sensibles en claro; la auditoría guarda quién/qué/cuándo, no secretos.

### 3.3 Eventos publicados por servicio (catálogo inicial)

| Servicio    | Routing key                | Disparador                        |
|-------------|----------------------------|-----------------------------------|
| auth-service| `auth.login.succeeded`     | Login correcto                    |
| auth-service| `auth.login.failed`        | Credenciales inválidas            |
| auth-service| `auth.token.refreshed`     | Refresh de token                  |
| user-service| `user.registered`          | Alta de usuario                   |
| user-service| `user.updated`             | Modificación de perfil            |
| user-service| `user.deleted`             | Baja de usuario                   |
| role-service| `role.assigned`            | Asignación de rol a usuario       |
| role-service| `role.revoked`             | Revocación de rol                 |
| role-service| `role.created`             | Alta de rol en el catálogo        |
| role-service| `role.updated`             | Modificación de rol (permisos/desc)|
| role-service| `role.deleted`             | Baja de rol del catálogo          |

Todos los consume `audit-service` (binding `#`). Futuros consumidores (notificaciones, proyecciones) se suscriben sin tocar a los productores.

---

## 4. DDD y Clean Architecture

### 4.1 Bounded contexts (un microservicio por contexto)

| Bounded context | Servicio       | Responsabilidad (lenguaje ubicuo)                              | Datos       |
|-----------------|----------------|---------------------------------------------------------------|-------------|
| Identidad/Acceso| auth-service   | Credenciales, sesiones, emisión/validación de tokens, OIDC    | PostgreSQL  |
| Usuario         | user-service   | Perfil, ciclo de vida del usuario                             | PostgreSQL  |
| Autorización    | role-service   | Roles, permisos, asignaciones                                 | PostgreSQL  |
| Auditoría       | audit-service  | Registro inmutable de hechos de acceso y cambios              | MongoDB     |
| Conocimiento/IA | ai-service     | Indexación de embeddings y respuesta aumentada (RAG)          | Qdrant      |
| Presentación    | gateway (BFF)  | Composición para la vista, borde de seguridad                 | Redis       |

Cada contexto es dueño de su almacenamiento (**database-per-service**): ningún servicio accede a la DB de otro. La integración es por API (síncrona) o por eventos (asíncrona). Auth, User y Role comparten instancia física de PostgreSQL pero con **esquemas/tablas separadas y sin joins cruzados**, preservando la frontera lógica (aceptable para despliegue local; en producción se separarían en instancias).

### 4.2 Capas por servicio (dependencias hacia adentro)

```mermaid
flowchart TB
    subgraph interface["interface (adapters de entrada)"]
        CTRL["Controllers REST"]
        CONS["Consumers RabbitMQ"]
        PRES["Presenters / DTOs"]
    end
    subgraph application["application (casos de uso)"]
        UC["Use Cases / Command & Query Handlers"]
        PORTS["Ports (interfaces): Repository, EventPublisher"]
    end
    subgraph domain["domain (núcleo)"]
        ENT["Entities / Aggregates"]
        VO["Value Objects"]
        DEVT["Domain Events"]
        DS["Domain Services"]
    end
    subgraph infrastructure["infrastructure (adapters de salida)"]
        REPO["TypeORM Repositories"]
        MQADP["RabbitMQ Publisher/Consumer"]
        CACHE["Redis client"]
        HTTP["HTTP clients a otros servicios"]
    end

    CTRL --> UC
    CONS --> UC
    UC --> PRES
    UC --> ENT
    UC --> PORTS
    ENT --> VO
    ENT --> DEVT
    UC --> DS
    REPO -. implementa .-> PORTS
    MQADP -. implementa .-> PORTS
    CACHE -. implementa .-> PORTS
    HTTP -. implementa .-> PORTS
```

**Regla de dependencia**: el sentido de las flechas de código apunta siempre hacia `domain`. `domain` no importa nada de `application`, `interface` ni `infrastructure`. `application` define **puertos** (interfaces) que `infrastructure` **implementa** (inversión de dependencias). Los frameworks (Nest, TypeORM, amqplib) viven solo en `infrastructure` e `interface`.

Estructura de carpetas propuesta por servicio (`services/<nombre>/src/`):

```
src/
  domain/            # entidades, value objects, eventos y servicios de dominio (puro TS)
  application/       # casos de uso + puertos (interfaces)
  infrastructure/    # repos TypeORM, publisher/consumer RabbitMQ, Redis, http clients
  interface/         # controllers REST, consumers, DTOs, mappers
  main.ts            # bootstrap Nest (composición de dependencias)
```

### 4.3 CQRS: aplicado con criterio
- **Sí aporta** en `audit-service`: el modelo de **escritura** (recibir eventos y guardarlos) está totalmente separado del de **lectura** (consultas/filtros para el panel de auditoría). Encajan de forma natural como Command (ingesta de evento) vs Query (consulta paginada/filtrada).
- **Sí aporta** en `user-service`/`role-service` de forma ligera: separar Command Handlers (mutaciones que emiten eventos) de Query Handlers (lecturas cacheables en Redis) clarifica responsabilidades sin necesidad de event sourcing.
- **No se aplica** event sourcing: la fuente de verdad sigue siendo el estado en la DB relacional; los eventos son notificaciones de integración, no el log de estado. Añadir ES aquí sería complejidad sin retorno.

---

## 5. Seguridad y escalabilidad

### 5.1 JWT distribuido con JWKS
- **Emisión**: `auth-service` firma los access tokens con **RS256** (par de claves asimétricas). Solo Auth posee la clave privada.
- **Distribución de clave pública**: Auth expone `GET /.well-known/jwks.json`. El gateway y cada servicio descargan y **cachean el JWKS en Redis** (con TTL y `kid` para rotación). Cada servicio valida firma + claims (`iss`, `aud`, `exp`) **localmente**, sin llamar a Auth por request.
- **Rotación de claves**: al rotar, Auth publica el nuevo `kid` en el JWKS y firma con la nueva clave; las claves antiguas permanecen en el set hasta que expiren los tokens que firmaron. Sin downtime.
- **Nota sobre el entorno local**: `.env.example` define `JWT_SECRET` (HS256) para arranque rápido en desarrollo. La arquitectura objetivo usa RS256/JWKS; `JWT_SECRET` queda como modo simplificado de dev. En producción se sustituye por el par de claves gestionado por Auth.
- **Access + Refresh tokens**: access token de vida corta (p.ej. 3600s, ya en `JWT_EXPIRES_IN`); refresh token de vida larga persistido/rotado en Auth. La **revocación** se implementa con una **denylist en Redis** (jti + TTL = tiempo restante del token) para invalidar tokens antes de su expiración natural (logout, compromiso).

### 5.2 Autorización
- El JWT porta `roles`/`scopes`. El gateway hace un chequeo grueso (autenticado + rol mínimo). Cada servicio aplica autorización fina con **guards de Nest** (`@Roles`, `CASL`/policy-based) según su propio contexto. `role-service` es la fuente de verdad; los cambios de rol propagan por evento y se refleja en el siguiente token emitido.

### 5.3 Rate limiting
- **Borde (gateway)**: límite por IP y por usuario con contadores en Redis (algoritmo token bucket / sliding window). Devuelve `429` con `Retry-After`.
- **Auth**: límite más estricto en `/login` y `/token` para frenar fuerza bruta y credential stuffing; los intentos fallidos emiten `auth.login.failed` (visible en auditoría) y alimentan bloqueo temporal por cuenta/IP.

### 5.4 Resiliencia y fallos en cascada
- **Timeouts**: toda llamada REST saliente (gateway→servicio, servicio→servicio) con timeout explícito (p.ej. 2–5 s). Nada espera indefinidamente.
- **Retries con backoff**: reintentos idempotentes con backoff exponencial + jitter solo en operaciones seguras (GET, publicación de eventos). Las mutaciones usan **claves de idempotencia** para evitar duplicados.
- **Circuit breaker**: en el gateway y clientes HTTP entre servicios. Si un servicio downstream falla repetidamente, el breaker abre y responde rápido con fallback/degradación (p.ej. datos cacheados o error controlado), evitando agotar hilos y propagar la caída.
- **Bulkheads**: pools de conexión y límites de concurrencia por dependencia para aislar fallos.
- **DLQ en RabbitMQ**: cada cola tiene DLX. Un mensaje que agota reintentos (nack) o supera TTL va a `*.dlq`, donde se inspecciona y reprocesa sin perder datos ni bloquear la cola principal. Colas y mensajes **durables** + `publisher confirms` para no perder eventos ante reinicios.
- **Consumo idempotente en auditoría**: `audit-service` deduplica por `eventId` (índice único en Mongo) para tolerar entregas *at-least-once* de RabbitMQ.
- **Health checks**: cada servicio expone `/health` (liveness/readiness) usando `@nestjs/terminus`; el compose ya define healthchecks de infraestructura.

### 5.5 Escalabilidad
- **Servicios stateless** (Auth, User, Role, Gateway, AI): escalan horizontalmente con réplicas; el estado vive en Postgres/Redis/Mongo/Qdrant.
- **Auditoría**: consumidor escalable con `prefetch` y **competing consumers** (varias instancias sobre la misma cola) para absorber picos de eventos.
- **Cache-aside en Redis** para perfiles y roles: reduce carga sobre PostgreSQL en lecturas frecuentes; invalidación dirigida al recibir eventos `user.updated`/`role.assigned`.
- **AI/RAG**: la indexación de embeddings es asíncrona y desacoplada de la consulta; Qdrant escala por colección/segmentos.

### 5.6 Superficie de seguridad adicional
- Secretos vía variables de entorno (`.env`, no versionado); en producción, gestor de secretos.
- Validación estricta de entrada (`class-validator`) en gateway y servicios; principio de mínimo privilegio en credenciales de DB y RabbitMQ.
- Datos sensibles (contraseñas con hashing fuerte tipo Argon2/bcrypt) nunca viajan en eventos ni logs de auditoría.
- Red interna `backend` aislada; solo el gateway (y front) exponen puertos hacia el exterior en el modelo objetivo.

---

## 6. Esqueleto de `docker-compose.yml`

Coherente con el `docker-compose.yml` existente en la raíz (mismos nombres de infraestructura, red `backend`, healthchecks y volúmenes). A continuación **solo los servicios de aplicación** que se añaden bajo la sección `services:` ya presente. La infraestructura (`postgres`, `mongo`, `redis`, `rabbitmq`, `qdrant`) no se repite aquí: ya está definida.

```yaml
# ============================================================
# Extracto: servicios de APLICACIÓN a añadir bajo `services:`
# del docker-compose.yml existente. La infraestructura
# (postgres, mongo, redis, rabbitmq, qdrant) ya está definida.
# ============================================================

  # ---------- auth-service: OAuth2/OIDC + JWT (JWKS) ----------
  auth-service:
    build: ./services/auth-service
    env_file: .env
    environment:
      POSTGRES_HOST: ${POSTGRES_HOST}
      REDIS_HOST: ${REDIS_HOST}
      RABBITMQ_URL: ${RABBITMQ_URL}
      JWT_EXPIRES_IN: ${JWT_EXPIRES_IN}
    depends_on:
      postgres: { condition: service_healthy }
      redis: { condition: service_healthy }
      rabbitmq: { condition: service_healthy }
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/health"]
      interval: 15s
      timeout: 5s
      retries: 5
    networks: [backend]

  # ---------- user-service: perfil y ciclo de vida ----------
  user-service:
    build: ./services/user-service
    env_file: .env
    depends_on:
      postgres: { condition: service_healthy }
      rabbitmq: { condition: service_healthy }
      auth-service: { condition: service_started }
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/health"]
      interval: 15s
      timeout: 5s
      retries: 5
    networks: [backend]

  # ---------- role-service: roles y permisos ----------
  role-service:
    build: ./services/role-service
    env_file: .env
    depends_on:
      postgres: { condition: service_healthy }
      rabbitmq: { condition: service_healthy }
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/health"]
      interval: 15s
      timeout: 5s
      retries: 5
    networks: [backend]

  # ---------- audit-service: consume eventos -> MongoDB ----------
  audit-service:
    build: ./services/audit-service
    env_file: .env
    environment:
      MONGO_URI: ${MONGO_URI}
      RABBITMQ_URL: ${RABBITMQ_URL}
    depends_on:
      mongo: { condition: service_healthy }
      rabbitmq: { condition: service_healthy }
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/health"]
      interval: 15s
      timeout: 5s
      retries: 5
    networks: [backend]

  # ---------- ai-service: RAG (Claude + Qdrant + embeddings) ----------
  ai-service:
    build: ./services/ai-service
    env_file: .env
    environment:
      QDRANT_URL: ${QDRANT_URL}
      ANTHROPIC_API_KEY: ${ANTHROPIC_API_KEY}
      ANTHROPIC_MODEL: ${ANTHROPIC_MODEL}
    depends_on:
      qdrant: { condition: service_started }
      rabbitmq: { condition: service_healthy }
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/health"]
      interval: 15s
      timeout: 5s
      retries: 5
    networks: [backend]

  # ---------- gateway / BFF: único punto de entrada ----------
  gateway:
    build: ./services/gateway
    env_file: .env
    ports:
      - "8080:3000"   # única puerta expuesta al exterior (junto al front)
    environment:
      REDIS_HOST: ${REDIS_HOST}
    depends_on:
      auth-service: { condition: service_started }
      user-service: { condition: service_started }
      role-service: { condition: service_started }
      ai-service: { condition: service_started }
      redis: { condition: service_healthy }
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/health"]
      interval: 15s
      timeout: 5s
      retries: 5
    networks: [backend]

  # ---------- frontend: Angular + NGRX ----------
  frontend:
    build: ./frontend
    ports:
      - "4200:80"
    depends_on:
      gateway: { condition: service_started }
    networks: [backend]

# NOTA: la sección `volumes:` y `networks:` ya existen en el
# docker-compose.yml raíz; no se redefinen en este extracto.
```

Convenciones asumidas (a respetar por `backend-dev`):
- Cada servicio Nest escucha en el puerto interno `3000`; solo `gateway` (8080) y `frontend` (4200) publican puertos al host.
- `env_file: .env` inyecta las variables ya definidas en `.env.example`.
- `depends_on` con `service_healthy` aprovecha los healthchecks existentes para orden de arranque correcto.

---

## Resumen de decisiones clave

- **Un microservicio por bounded context** con database-per-service; Auth/User/Role comparten instancia física de PostgreSQL pero con fronteras lógicas estrictas (sin joins cruzados).
- **Comunicación híbrida**: REST síncrono para operaciones con respuesta inmediata; eventos RabbitMQ asíncronos para propagar hechos de dominio. La auditoría está fuera del camino crítico.
- **RabbitMQ sobre Kafka** por routing por tópico, DLQ nativa y menor coste operativo para un volumen moderado de eventos de dominio.
- **JWT RS256 + JWKS** para validación distribuida sin cuello de botella en Auth; revocación vía denylist en Redis; tokens de vida corta + refresh.
- **Clean Architecture** con dependencias hacia el dominio y puertos/adaptadores; frameworks confinados a infrastructure/interface. **CQRS ligero** donde aporta (auditoría, lecturas cacheables), sin event sourcing.
- **Resiliencia por capas**: timeouts, retries con backoff idempotentes, circuit breaker, bulkheads, DLQ y consumo idempotente por `eventId`.
- **Compose coherente** con la infraestructura existente: se añaden solo los servicios de aplicación sobre la red `backend`, reutilizando healthchecks y `.env`.
