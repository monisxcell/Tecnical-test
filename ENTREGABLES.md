# Checklist de entregables

Mapa de cada entregable solicitado contra su ubicación en el repositorio.

---

## Ejercicio 1 — Diseño y Arquitectura de Software

| Entregable | Estado | Ubicación |
|------------|:------:|-----------|
| Diagrama(s) de arquitectura (Mermaid) | ✅ | `docs/01-arquitectura.md` §1 (3 diagramas: general, mensajería, flujo) |
| Justificación de decisiones técnicas | ✅ | `docs/01-arquitectura.md` §2 (con trade-offs por tecnología) |
| Flujo de datos entre microservicios | ✅ | `docs/01-arquitectura.md` §3 (+ ejemplo end-to-end) |
| Diseño de `docker-compose.yml` | ✅ | `docker-compose.yml` (real) + esqueleto en §6 |
| Aplicación de DDD y Clean Architecture | ✅ | `docs/01-arquitectura.md` §4 |
| Comunicación síncrona (REST) y asíncrona (RabbitMQ) | ✅ | §1–§3; implementado en los servicios |
| Estrategia multi-DB | ✅ | PostgreSQL (transaccional), MongoDB (auditoría), Redis (cache) |
| Módulo de IA con RAG en la arquitectura | ✅ | §2.6; `ai-service` |
| Seguridad, escalabilidad y resiliencia | ✅ | `docs/01-arquitectura.md` §5 |

## Ejercicio 2 — Implementación de Microservicios

| Entregable | Estado | Ubicación |
|------------|:------:|-----------|
| ≥3-4 microservicios independientes | ✅ | `services/` — auth, user, role, audit, gateway (5) |
| Código fuente de todos los microservicios | ✅ | `services/*/src/` |
| Comunicación REST entre servicios | ✅ | Gateway → servicios; ai → user-service |
| Comunicación asíncrona (RabbitMQ) | ✅ | Eventos `domain.events` → audit-service |
| DDD y Clean Architecture en cada servicio | ✅ | Capas `domain/application/infrastructure/interface`; dominio+aplicación sin framework |
| Autenticación OAuth2/OIDC distribuida (JWT) | ✅ | auth-service emite; cada servicio valida localmente |
| Estrategia multi-DB | ✅ | PostgreSQL + MongoDB + Redis |
| Dockerfile por microservicio | ✅ | `services/*/Dockerfile` (multi-stage, usuario no root) |
| `docker-compose.yml` funcional | ✅ | Raíz — valida con `docker compose config` |
| Tests unitarios, coverage ≥70% | ✅ | Real 92–98% por servicio (`npm test -- --coverage`) |
| Logging estructurado (JSON) | ✅ | pino con `traceId` en todos |
| Seguridad OWASP (validación, sanitización) | ✅ | ValidationPipe estricto, guards, rate limiting; revisado por security-reviewer |

## Ejercicio 3 — Desarrollo Front-end

| Entregable | Estado | Ubicación |
|------------|:------:|-----------|
| UI en Angular con TypeScript | ✅ | `frontend/` (Angular 20) |
| State management (NGRX) | ✅ | `frontend/src/app/store/` (auth, users, roles) |
| Integración con los microservicios (vía gateway) | ✅ | Servicios HTTP tipados + interceptor JWT |
| Loading states | ✅ | Skeletons/spinners en cada operación |
| Manejo de errores (mensajes) | ✅ | Mapeo 401/403/429/503; componente de alerta |
| Validación de formularios | ✅ | Reactive forms con feedback |
| Feedback visual | ✅ | Botones deshabilitados, mensajes de éxito/error |
| Tests (Jest + Angular Testing) | ✅ | 132 tests, cobertura ~96% |
| Dockerización del front-end | ✅ | `frontend/Dockerfile` (nginx) + servicio en compose |

## Ejercicio 4 — Desempeño bajo presión (diagnóstico)

| Entregable | Estado | Ubicación |
|------------|:------:|-----------|
| Hipótesis sobre causas | ✅ | `docs/04-diagnostico.md` §2 (6 hipótesis priorizadas) |
| Plan de diagnóstico sistemático con logs | ✅ | §3 (con `traceId`) |
| Uso de logs centralizados | ✅ | §4 |
| Problemas específicos de IA (latencia/costos/rate limit) | ✅ | §5 |
| Comunicación a stakeholders | ✅ | §6 (con plantilla) |

## Ejercicio 5 — Integración de IA y Agentes

| Entregable | Estado | Ubicación |
|------------|:------:|-----------|
| Agente de IA integrado (Claude) | ✅ | `services/ai-service/` |
| RAG con vector database (Qdrant) | ✅ | Colección `knowledge_base`, dim 384, distancia coseno |
| Pipeline de embeddings | ✅ | Local `all-MiniLM-L6-v2` → Qdrant (`POST /api/ai/ingest`) |
| Estrategia de prompt engineering documentada | ✅ | `docs/prompt-engineering.md` |
| Evaluación: latencia | ✅ | Medida por respuesta + `GET /api/ai/metrics` |
| Evaluación: costo de tokens (input/output) | ✅ | `usage` de Claude → costo USD |
| Validación básica de calidad de respuesta | ✅ | Grounding / respuesta no vacía |
| Integración con un microservicio | ✅ | `POST /api/ai/reports/users` → user-service |
| Manejo de errores y rate limiting de la API | ✅ | Retry+backoff+jitter ante 429; timeouts |

---

## Resumen de calidad

- **~900 tests** en total (backend + front-end + IA), todos en verde. Cobertura real **92–98%** (umbral exigido: 70%).
- Cada servicio pasó **revisión de código** (calidad/arquitectura) y **revisión de seguridad** (OWASP), con las correcciones importantes aplicadas.
- Un hallazgo **crítico** (endpoint de ingesta de IA sin control de rol → prompt injection almacenado) fue detectado y **corregido**.

## Pendientes documentados (mejoras coordinadas, no bloqueantes)

- Actualización de `@nestjs/*` v10 → v11 (vulnerabilidades transitivas conocidas).
- ai-service: actualización/migración de `@xenova/transformers` (cadena `protobufjs`); mitigado con allowlist de modelo de embeddings.
- Migración de JWT HS256 (dev) → RS256/JWKS (producción); el firmador ya está abstraído.
- Refresh token del front-end a cookie `HttpOnly` (requiere cambio coordinado gateway/auth); mitigado con CSP.
