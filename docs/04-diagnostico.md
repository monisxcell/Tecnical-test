# 04 — Diagnóstico bajo presión: incidente en producción

## Escenario

> "Los usuarios no pueden guardar registros, algunos microservicios responden con errores 500, y hay reportes de alta latencia en las respuestas de los agentes de IA."

Este documento describe cómo se diagnosticaría y comunicaría el incidente en el sistema de microservicios descrito en `01-arquitectura.md` (gateway, auth/user/role/audit/ai-service, PostgreSQL, MongoDB, Redis, RabbitMQ, Qdrant, Claude). El enfoque es **sistemático**: estabilizar, formar hipótesis priorizadas, verificarlas con evidencia (logs estructurados y métricas), aislar la causa raíz y comunicar en paralelo.

---

## 1. Primeros 5 minutos: acotar el impacto (triage)

Antes de teorizar, medir el alcance con datos objetivos:

1. **¿Qué está roto y qué no?** Golpear los `GET /health` de cada servicio (todos exponen readiness con `@nestjs/terminus`). Un `/health` que falla apunta directo a la dependencia caída (Postgres, Redis, Mongo, RabbitMQ, Qdrant).
2. **¿Todos los usuarios o algunos?** "No pueden guardar registros" — ¿es el 100% o un porcentaje? Revisar tasa de error 5xx en el gateway por ruta.
3. **¿Desde cuándo?** Correlacionar el inicio de los errores con el último despliegue, migración de BD o cambio de configuración. La causa más común de un incidente súbito es "algo cambió".
4. **¿Se está degradando o estable?** Define si hay que actuar en caliente (rollback inmediato) o hay margen para diagnosticar.

**Herramienta clave — `traceId`:** cada request entra por el gateway, que genera un `x-request-id`/`traceId` y lo propaga a todos los servicios downstream. Todos los logs son JSON estructurado (pino) e incluyen ese `traceId`. Tomar **un** request fallido y seguir su `traceId` a través de los servicios reconstruye la cadena completa del fallo en segundos.

---

## 2. Hipótesis priorizadas

Ordenadas por probabilidad × facilidad de verificación (verificar primero lo barato y lo más probable).

### H1 — Base de datos: pool de conexiones agotado o BD saturada (ALTA probabilidad)
"No pueden guardar registros" + 500 apunta primero a la capa de persistencia. Causas típicas:
- Pool de conexiones de TypeORM agotado (conexiones no liberadas, o carga > tamaño del pool).
- PostgreSQL saturado: locks, una query lenta bloqueando, disco lleno, o `too many connections`.
- Una migración reciente que dejó un esquema inconsistente.

**Cómo verificar:** buscar en los logs de user/auth/role-service errores de driver (`connection timeout`, `pool exhausted`, `deadlock detected`); revisar métricas de PostgreSQL (`pg_stat_activity`: conexiones activas/idle-in-transaction, queries de larga duración). Es lo primero porque las escrituras fallan y es rápido de confirmar.

### H2 — Fallo en cascada entre servicios (ALTA)
Un servicio downstream lento/caído arrastra a los de arriba. Ej.: si `user-service` tarda por H1, el gateway acumula requests en vuelo y agota sus propios recursos. Nuestro diseño lo mitiga con **circuit breaker** (opossum, uno por servicio) + timeouts en el gateway: si el breaker está *abierto*, el gateway responde 503 rápido en vez de colgarse.

**Cómo verificar:** en los logs del gateway, buscar `CircuitOpenError`/503 por servicio → identifica **cuál** downstream está enfermo. El breaker abierto es una señal, no la causa: apunta al servicio realmente afectado.

### H3 — Redis caído o saturado (MEDIA)
Redis sostiene cache-aside, denylist de JWT y rate limiting del gateway. Si cae:
- El diseño degrada con gracia en cache (fallback a BD), pero...
- La denylist de tokens **falla-cerrado** (si Redis no responde, el guard deniega) → esto puede explicar 401/500 masivos en endpoints autenticados.
- El rate limiting del gateway podría fallar.

**Cómo verificar:** `GET /health` de auth-service (incluye ping a Redis), logs con errores de `ioredis`, y `redis-cli INFO` (memoria, `evicted_keys`, clientes conectados).

### H4 — RabbitMQ: cola atascada / auditoría rezagada (MEDIA-BAJA para el "no guardar")
La publicación de eventos es **best-effort y fuera del camino crítico**: si RabbitMQ está lento, el registro de usuario **igual debe completarse**. Por tanto RabbitMQ es una causa **improbable** del "no puedo guardar" — pero sí explica síntomas secundarios: auditoría desactualizada, o acumulación en la DLQ (`audit.events.dlq`).

**Cómo verificar:** panel de RabbitMQ (`http://localhost:15672`): profundidad de colas, mensajes *unacked*, tamaño de la DLQ. Si el `audit-service` publica a la retry queue pero no confirma, se vería aquí. Que "no se pueda guardar" NO debería depender de RabbitMQ; si lo hace, hay un acoplamiento indebido que corregir.

### H5 — Agentes de IA: latencia/rate limit/costos (ALTA para el síntoma de IA, aislada del resto)
La "alta latencia en IA" es un síntoma **separable**. El `ai-service` está desacoplado (el gateway lo enruta aparte, con su propio breaker y throttle). Causas específicas de IA:
- **Latencia**: la API de Claude tarda más de lo normal, o se recupera demasiado contexto (top-k alto) inflando los tokens de entrada.
- **Rate limiting (429)**: si se supera la cuota de la API, el cliente reintenta con backoff → la latencia percibida se dispara.
- **Costos de tokens**: prompts con demasiado contexto disparan el costo por respuesta.

**Cómo verificar:** el `ai-service` **instrumenta cada respuesta** con latencia (ms) y tokens (input/output) + `GET /api/ai/metrics` agregado; los logs incluyen esas métricas por `traceId`. Buscar `LlmRateLimitedError` (429) o latencias altas con conteos de tokens de entrada elevados.

### H6 — Red / DNS / configuración (BAJA, pero barata de descartar)
Problemas de resolución entre contenedores, una variable de entorno mal puesta tras un deploy, o certificados. Se descarta rápido con los `/health` y probando conectividad entre contenedores.

---

## 3. Plan de diagnóstico sistemático

```
Paso 0  Triage: /health de todos los servicios + tasa de 5xx por ruta en el gateway.
        ¿Coincide el inicio con un deploy/migración? → si sí, evaluar ROLLBACK ya.

Paso 1  Tomar un traceId de un request fallido (guardar/registrar) y seguirlo por
        los logs JSON de gateway → user-service → (Postgres / RabbitMQ).
        El punto donde el traceId "muere" o arroja el error es la capa culpable.

Paso 2  Según dónde falla:
        · Error de BD/pool  → H1: inspeccionar Postgres (pg_stat_activity, locks, conexiones).
        · CircuitOpenError  → H2: el gateway ya señala QUÉ downstream; ir a sus logs.
        · Error de Redis    → H3: health de auth + redis-cli INFO.
        · Nada raro en BD   → revisar Redis/denylist (401/500 en auth) y config.

Paso 3  IA en paralelo (equipo/persona distinta): revisar /api/ai/metrics y logs del
        ai-service por latencia/tokens/429. Es independiente del fallo de escritura.

Paso 4  Confirmar causa raíz con evidencia (no correlación): reproducir el error con
        el traceId, ver el stack en el log estructurado, validar la métrica que lo respalda.

Paso 5  Mitigar → verificar recuperación (tasa de 5xx baja, /health verde, colas drenando).
```

### Prioridad de acciones (qué verificar primero)
1. **Estabilizar** antes que entender: si hay un deploy reciente sospechoso, **rollback** primero, diagnóstico después.
2. **Persistencia (H1)** — es la explicación más directa del "no puedo guardar".
3. **Cascada/breaker (H2)** — el gateway ya te dice qué servicio señalar.
4. **Redis (H3)** — por el fallo-cerrado de la denylist de JWT.
5. **IA (H5)** — en paralelo, porque es un dominio aislado.
6. **RabbitMQ (H4) / red (H6)** — descartar; improbables como causa del "no guardar".

---

## 4. Uso de logs centralizados

En este sistema, el diagnóstico se apoya en que **todo log es JSON estructurado (pino) con `traceId`, `producer` (servicio) y nivel**. En un entorno real se enviarían a un stack centralizado (ELK/Loki/Datadog); localmente, `docker compose logs` agrega todos los servicios.

Qué permite:
- **Correlación por `traceId`**: `traceId:"abc-123"` devuelve la traza completa de un request cruzando todos los servicios, en orden — sin adivinar.
- **Filtrado por servicio y severidad**: `producer:"user-service" AND level:"error"` aísla el foco.
- **Detección de patrón**: agrupar errores por tipo/servicio en la ventana del incidente muestra si es un único servicio o transversal (p.ej. todos apuntando a Postgres = causa común).
- **Sin fugas**: los logs redactan secretos/PII (authorization, password, tokens; email enmascarado; el `audit-service` además redacta claves sensibles del payload), así que se pueden compartir en la investigación sin exponer datos.
- **Auditoría como fuente secundaria**: `GET /api/audit` (MongoDB) da el historial de hechos de dominio (logins fallidos, cambios) para reconstruir la línea de tiempo del negocio, complementando los logs técnicos.

---

## 5. Problemas específicos de los agentes de IA

Tratados aparte porque tienen métricas y modos de fallo propios:

| Problema | Cómo se detecta | Mitigación |
|----------|-----------------|------------|
| **Alta latencia** | `/api/ai/metrics` y logs con latencia por `traceId`; correlacionar con tokens de entrada | Reducir top-k/tamaño de contexto (presupuesto de tokens ya implementado); timeouts; caché de respuestas frecuentes |
| **Rate limiting (429)** | `LlmRateLimitedError` en logs; el cliente ya honra `retry-after` con backoff+jitter | Backoff (implementado); colas/concurrencia limitada hacia Claude; subir cuota si es recurrente |
| **Costos de tokens** | Métrica de tokens input/output + costo USD por respuesta | Recuperar solo el contexto necesario, prompts concisos, límites de longitud (implementados); modelo más barato para tareas simples |
| **Fallo en cascada por IA** | `CircuitOpenError` del breaker de `ai-service` en el gateway | El ai-service está aislado con su propio breaker/throttle; su caída NO afecta auth/user/role |

Clave de diseño: **el ai-service es la dependencia más lenta y cara, por eso está desacoplado**. Su latencia no debe propagarse al núcleo transaccional. Si el incidente de "no guardar" coincidiera con la latencia de IA, eso indicaría un acoplamiento indebido a investigar (no debería existir en esta arquitectura).

---

## 6. Comunicación a stakeholders

Comunicar **en paralelo** al diagnóstico, no al final. Estructura clara y por audiencia:

**Formato de actualización (cada 15–30 min mientras dure):**
```
[INCIDENTE #123 · SEV-2 · EN CURSO]
Impacto:   ~30% de usuarios no pueden guardar cambios de perfil desde 14:05.
           Login y consultas funcionan. IA con latencia elevada (degradada, no caída).
Causa:     Bajo investigación — indicios apuntan a saturación de la base de datos
           de usuarios (pool de conexiones). Confirmando.
Acciones:  Escalado del pool aplicado; monitoreando recuperación. Rollback del
           deploy de las 14:00 preparado como plan B.
Próxima actualización: 14:45 o antes si hay cambios.
```

Principios:
- **Impacto primero, en lenguaje de negocio** (qué no pueden hacer los usuarios y cuántos), no jerga técnica.
- **Honestidad sobre la certeza**: distinguir "indicios apuntan a" de "causa confirmada".
- **Cadencia predecible**: comprometer una próxima hora de actualización y cumplirla; el silencio genera más ansiedad que las malas noticias.
- **Audiencias distintas**: a soporte/negocio → impacto y ETA; a ingeniería → detalle técnico e hipótesis en el canal del incidente.
- **Cierre con post-mortem**: al resolver, causa raíz, línea de tiempo y acciones preventivas (sin culpar personas — blameless).

---

## Resumen

1. **Triage con datos** (`/health`, tasa de 5xx, ¿hubo deploy?) antes de teorizar.
2. **Seguir un `traceId`** por los logs JSON estructurados para localizar la capa culpable sin adivinar.
3. **Hipótesis priorizadas**: persistencia (H1) y cascada/breaker (H2) primero para el "no guardar"; Redis (H3) por el fallo-cerrado de JWT; IA (H5) en paralelo por estar aislada.
4. **El diseño ayuda al diagnóstico**: circuit breakers que señalan el servicio enfermo, auditoría best-effort fuera del camino crítico, y el ai-service instrumentado con latencia/tokens y desacoplado.
5. **Comunicar en paralelo**, con impacto de negocio, honestidad sobre la certeza y cadencia fija.
