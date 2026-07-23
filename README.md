# Sistema de Gestión de Usuarios — Microservicios + IA

Sistema de gestión de usuarios basado en **microservicios**, con autenticación, autorización, auditoría de accesos, gestión de roles, un **front-end** en Angular y un **agente de IA con RAG**. Todo se ejecuta localmente con Docker.

---

## Arquitectura

Documento completo con diagramas, justificación técnica y aplicación de DDD/Clean Architecture: **[`docs/01-arquitectura.md`](docs/01-arquitectura.md)**.

```
Angular (NGRX)  →  API Gateway / BFF  →  ┬→ auth-service   → PostgreSQL + Redis
                                          ├→ user-service   → PostgreSQL + Redis
                                          ├→ role-service   → PostgreSQL + Redis
                                          ├→ ai-service     → Qdrant + Claude
                                          └→ audit-service  → MongoDB
                    auth/user/role  ──(eventos)──→  RabbitMQ  ──→  audit-service
```

| Componente | Tecnología | Rol |
|------------|-----------|-----|
| **gateway** | NestJS | Puerta de entrada única / BFF: enrutamiento, JWT de borde, rate limiting (Redis), circuit breaker, CORS |
| **auth-service** | NestJS + PostgreSQL + Redis | Autenticación OAuth2/OIDC, emisión/validación de JWT, refresh, revocación |
| **user-service** | NestJS + PostgreSQL + Redis | Gestión de perfiles de usuario (admin + self-service) |
| **role-service** | NestJS + PostgreSQL + Redis | Roles, permisos y asignaciones |
| **audit-service** | NestJS + MongoDB | Auditoría inmutable; consume eventos de RabbitMQ (CQRS + DLQ) |
| **ai-service** | NestJS + Qdrant + Claude | Agente de IA con RAG, embeddings locales, métricas de latencia/tokens |
| **frontend** | Angular + NGRX + nginx | Interfaz de usuario |
| Infraestructura | PostgreSQL · MongoDB · Redis · RabbitMQ · Qdrant | Datos y mensajería |

Cada microservicio aplica **DDD + Clean Architecture** (capas `domain / application / infrastructure / interface`, con la capa de dominio y aplicación libres de framework), logging estructurado JSON, y tests con cobertura ≥70%.

---

## Requisitos previos

- Docker y Docker Compose
- (Opcional, para desarrollo/tests fuera de contenedor) Node.js 20+
- (Opcional, para la IA en vivo) una `ANTHROPIC_API_KEY` — el resto del sistema funciona sin ella

## Ejecución del sistema completo

```bash
# 1. Crear el archivo de variables de entorno a partir de la plantilla
cp .env.example .env
#    Edita .env: contraseñas y, si vas a usar la IA, ANTHROPIC_API_KEY.

# 2. Levantar todo el sistema (infraestructura + microservicios + front-end)
docker compose up --build

# 3. Detener
docker compose down            # conserva los datos
docker compose down -v         # elimina también los volúmenes (reset total)
```

### Seed de administrador (demo)

Tras levantar el sistema, crea un usuario administrador listo para la demo con el
script idempotente (puede ejecutarse varias veces sin efectos duplicados):

```bash
./scripts/seed-admin.sh
```

Qué hace:

1. Registra al admin vía el gateway (`POST /api/auth/register`). auth-service
   responde `202 Accepted` tanto si es nuevo como si ya existía (anti-enumeración),
   así que reejecutarlo es seguro.
2. Resuelve el `userId` del admin (es el `sub` del JWT). El perfil se crea solo,
   de forma asíncrona, por el consumidor de `user-service` (evento
   `auth.credential.registered`).
3. Bootstrapea el rol `admin`: garantiza que exista y que esté asignado al
   `userId`. Como asignar roles por API es admin-only (problema del primer admin),
   **solo para este bootstrap** se inserta directamente en el esquema `role` de
   Postgres (`role.roles` y `role.user_role_assignments`), de forma idempotente.

Credenciales y destino configurables por `.env` (defaults): `ADMIN_EMAIL=admin@example.com`,
`ADMIN_PASSWORD=Admin123!`, `ADMIN_ROLE=admin`, `GATEWAY_URL=http://localhost:8080`.

Después del seed, al hacer login el admin el JWT incluye `roles: ["admin"]`.
auth-service resuelve los roles desde role-service en el momento de emitir el
token, por lo que **un cambio de rol se refleja en el siguiente login/refresh**
(el JWT es stateless).

### Puertos expuestos

| URL | Servicio |
|-----|----------|
| http://localhost:4200 | Front-end (Angular) |
| http://localhost:8080 | API Gateway (`/api/*`) |
| http://localhost:15672 | RabbitMQ (panel admin) |
| http://localhost:6333 | Qdrant (API) |
| localhost:5432 / 27017 / 6379 | PostgreSQL / MongoDB / Redis |

> El front-end y el gateway son los únicos puntos pensados para exponerse; los microservicios internos escuchan en el puerto 3000 dentro de la red `backend`.

---

## Flujo funcional

1. **Registro / login** en el front-end → el gateway enruta a `auth-service`, que emite un **JWT**.
2. El front-end guarda el token; el interceptor lo adjunta a cada petición y hace **refresh** automático al expirar.
3. **Gestión de usuarios y roles** → gateway → `user-service` / `role-service` (con autorización admin vs self-service).
4. Cada cambio publica un **evento** en RabbitMQ que `audit-service` persiste en MongoDB (auditoría inmutable).
5. **Consultas de IA** → `POST /api/ai/query` → RAG sobre Qdrant + Claude, con métricas de latencia y tokens.

---

## Testing

Cada microservicio y el front-end incluyen tests con cobertura mínima del 70% (real: 92–98%):

```bash
# Un microservicio
cd services/<nombre-servicio> && npm install && npm test -- --coverage

# Front-end
cd frontend && npm install && npm test -- --coverage
```

---

## Estructura del repositorio

```
.
├─ docker-compose.yml          # Orquesta infraestructura + microservicios + front-end
├─ .env.example                # Plantilla de variables de entorno
├─ ENTREGABLES.md              # Checklist de entregables
├─ docs/
│  ├─ 01-arquitectura.md       # Arquitectura, diagramas, DDD/Clean, docker-compose
│  ├─ 04-diagnostico.md        # Diagnóstico de incidente en producción
│  └─ prompt-engineering.md    # Estrategia de prompt engineering del ai-service
├─ services/
│  ├─ gateway/                 # BFF (cada servicio tiene su README, Dockerfile y tests)
│  ├─ auth-service/
│  ├─ user-service/
│  ├─ role-service/
│  ├─ audit-service/
│  └─ ai-service/
└─ frontend/                   # Aplicación Angular + NGRX (Dockerfile + nginx)
```

Cada carpeta de servicio tiene su **README propio** con endpoints, eventos, decisiones y cómo ejecutarlo/testearlo.

---

## Notas de seguridad y decisiones

- **JWT**: en desarrollo se firma con HS256 (`JWT_SECRET`); el firmador está abstraído para migrar a RS256/JWKS sin tocar la lógica de negocio.
- **Autorización distribuida**: cada servicio valida el token localmente (sin llamar a auth por request); autorización fina admin/ownership por servicio.
- **Resiliencia**: circuit breaker + timeouts en el gateway; DLQ + reintentos idempotentes con publisher confirms en la auditoría.
- **Pendiente coordinado**: actualización de `@nestjs/*` v10 → v11 (vulnerabilidades transitivas conocidas; documentado en cada servicio).
