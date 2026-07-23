# ai-service — Agente de IA con RAG (Claude + Qdrant + embeddings locales)

Microservicio del contexto **Conocimiento/IA** (architecture doc 4.1). Responde
consultas en lenguaje natural fundamentadas en una base de conocimiento
(Retrieval-Augmented Generation) y genera reportes a partir de datos de
`user-service`. Usa **embeddings locales** (sin segunda API key), **Qdrant** como
base vectorial y **Anthropic Claude** (API de mensajes) para la síntesis final.

Stack: **NestJS + TypeScript**, Clean Architecture/DDD (dominio y `application`
sin `@nestjs`), puerto interno `3000`. Todos los endpoints van bajo `/api/ai/*`,
protegidos con JWT (Bearer) y rate limiting; el gateway ya enruta ese prefijo
aquí.

---

## 1. Arquitectura por capas

```
src/
  domain/            # entidades/VO puros (DocumentChunk, RetrievedChunk) + errores
  application/       # casos de uso + puertos (interfaces) + servicios puros
    ports/           # EmbeddingModel, VectorStore, LlmClient, UserDirectory, ...
    services/        # text-chunker, prompt-builder, cost-estimator, quality-evaluator
    use-cases/       # ingest, query (RAG), generate-user-report, get-metrics
  infrastructure/    # adaptadores: Xenova (embeddings), Qdrant (REST), Claude, HTTP
  interface/http/    # controllers, DTOs, guard JWT, filtro de errores
```

Regla de dependencia: todo apunta hacia `domain`. `application` define **puertos**
que `infrastructure` implementa (inversión de dependencias). El wiring se hace en
`app.module.ts` con `useFactory`/`inject`, manteniendo los casos de uso como
clases TS puras.

---

## 2. Flujo RAG completo (POST /api/ai/query)

```
consulta NL
  -> [1] embedding local de la consulta (all-MiniLM-L6-v2, 384-d)
  -> [2] Qdrant: búsqueda por similitud coseno (top-k)
  -> [3] filtro por score mínimo + presupuesto de contexto (más relevante primero)
  -> [4] prompt-builder: system prompt + contexto numerado + pregunta
  -> [5] Claude (messages API): respuesta fundamentada, cita fuentes [n]
  -> [6] evaluación: latencia, tokens, coste, calidad (grounding)
  -> respuesta { answer, sources[], evaluation }
```

Cada paso vive detrás de un puerto, así que la orquestación (`query-agent.use-case.ts`)
es determinista y testeable con dobles.

### Pipeline de embeddings (POST /api/ai/ingest)

```
documentos -> troceado con solape (text-chunker) -> DocumentChunk (validación de dominio)
  -> embeddings locales en lote -> ensureCollection(dim) -> upsert en Qdrant
```

- **Modelo de embeddings**: `Xenova/all-MiniLM-L6-v2` vía `@xenova/transformers`
  (ONNX en proceso, sin API key externa). Mean pooling + normalización L2.
- **Dimensión de la colección Qdrant**: **384**, distancia **Cosine** (coherente
  con vectores normalizados). Colección por defecto: `knowledge_base`.
- La librería pesada se importa de forma perezosa; el modelo se descarga/cachea
  en el primer uso (`TRANSFORMERS_CACHE=/app/.cache` en el contenedor).

---

## 3. Endpoints

| Método | Ruta (interna) | Ruta vía gateway | Descripción |
|---|---|---|---|
| POST | `/api/ai/query` | `/api/ai/query` | Q&A RAG sobre la base de conocimiento |
| POST | `/api/ai/ingest` | `/api/ai/ingest` | Ingesta: documentos → embeddings → Qdrant |
| POST | `/api/ai/reports/users` | `/api/ai/reports/users` | Reporte a partir de datos de user-service |
| GET | `/api/ai/metrics` | `/api/ai/metrics` | Métricas agregadas (latencia/tokens/coste/grounding) |
| GET | `/health` | — | Liveness/readiness (Terminus + Qdrant) |

Todos los `/api/ai/*` requieren `Authorization: Bearer <access token>` y están
sujetos a `ThrottlerGuard`. Autorización adicional:

- `POST /api/ai/ingest` requiere un **rol de curador** (`AI_INGEST_ROLES`,
  default `admin`, case-insensitive, fail-closed): solo ese rol puede escribir
  en la base de conocimiento. Un usuario autenticado sin ese rol recibe **403**.
  Es la defensa principal contra el **envenenamiento del KB / prompt injection
  almacenado**. Además, `/ingest` tiene un **throttle dedicado más estricto**
  (`AI_INGEST_THROTTLE_*`, default 5/min) frente al general (`AI_THROTTLE_*`).

**Ejemplo `POST /api/ai/query`:**

```jsonc
// request
{ "query": "¿Cuál es la ventana de reembolso?", "topK": 5 }

// response
{
  "answer": "El reembolso se permite dentro de los 30 días [1].",
  "sources": [{ "index": 1, "source": "policies.md", "id": "…", "score": 0.842 }],
  "evaluation": {
    "latencyMs": 734,
    "model": "claude-opus-4-8",
    "usage": { "inputTokens": 512, "outputTokens": 48, "cachedInputTokens": 0, "totalTokens": 560 },
    "cost": { "inputCostUsd": 0.00256, "outputCostUsd": 0.0012, "totalCostUsd": 0.00376 },
    "quality": { "passed": true, "grounded": true, "refused": false, "answerLength": 41, "reasons": [] }
  }
}
```

---

## 4. Integración con user-service

`POST /api/ai/reports/users` implementa el caso de uso de reporte
(`generate-user-report.use-case.ts`):

1. Llama a `user-service` por REST (`GET /api/users`) a través de su URL interna
   `USER_SERVICE_URL` (red `backend`), **propagando el JWT del llamante** y el
   `x-request-id` para trazabilidad. `user-service` aplica su propia autorización.
2. Inyecta los registros de usuario como **contexto directo** (no vectorial: es
   un conjunto pequeño, acotado y sensible a la frescura) en el prompt de reporte.
3. Llama a Claude y devuelve un informe factual + las fuentes (`user:<id>`) +
   la misma evaluación (latencia/tokens/coste) que el flujo RAG.

El cliente HTTP (`user-service-client.ts`) aplica timeout y mapea fallos a un
error de dominio (`UpstreamServiceError` → HTTP 503).

### Flujo de datos y PII enviada al proveedor (M3)

Al generar un reporte, los registros se serializan como JSON no falsificable y
se **minimiza la PII** enviada al proveedor externo (Anthropic):

| Campo | ¿Se envía a Claude? | Nota |
|---|---|---|
| `id` | Sí | Identificador interno; permite citar `user:<id>` |
| `name` | Sí | Necesario para que el informe referencie usuarios |
| email | **No** (solo el dominio) | Se envía `emailDomain` (p.ej. `x.io`), no la dirección |
| `active` | Sí | Métrica clave del informe |
| `createdAt` | Sí (si existe) | Para patrones temporales |

La dirección de correo completa **nunca** sale hacia el LLM. Si un caso de uso
no requiriera `name`, también podría seudonimizarse.

---

## 5. Evaluación: latencia y coste de tokens

Por cada respuesta se calcula y se expone en el campo `evaluation` (y en los logs
estructurados con `traceId`):

- **Latencia (ms)**: un `Clock` inyectable mide el tiempo de pared del camino
  completo recuperar+generar (`clock.now()` antes/después).
- **Coste de tokens**: se usa el `usage` que devuelve Claude
  (`input_tokens`, `output_tokens`, `cache_read_input_tokens`,
  `cache_creation_input_tokens`) y `cost-estimator.ts` lo convierte a USD según
  `AI_INPUT_COST_PER_MTOK` / `AI_OUTPUT_COST_PER_MTOK` (lecturas de cache a ~0.1x,
  escrituras a ~1.25x).
- **Calidad (heurística)**: `quality-evaluator.ts` marca `grounded` (la respuesta
  cita `[n]`), `refused` (rechazo bien formado) y `passed`.

`GET /api/ai/metrics` agrega estas métricas **en memoria** (totales, medias,
`groundedRate`, desglose por operación) para inspección rápida.

> **Métricas por réplica.** El agregado es **local al proceso**: cada réplica
> reporta sus propios contadores. Para el despliegue actual se asume **réplica
> única** del `ai-service`. Escalar horizontalmente requeriría exponer las
> métricas a un recolector compartido (p.ej. un exporter Prometheus + `/metrics`
> scrapeado por réplica), que queda como trabajo futuro; no se monta un store
> compartido para no añadir acoplamiento innecesario.

---

## 6. Robustez y seguridad

- **Autorización de ingesta (anti-envenenamiento del KB)**: `/ingest` exige rol
  de curador (`IngestRolesGuard`, `AI_INGEST_ROLES`, fail-closed) → un usuario
  sin ese rol recibe 403; nunca puede almacenar contenido en el vector store.
- **Anti prompt-injection**: separación system/usuario, contexto y datos
  encapsulados en delimitadores (`<context>`, `<question>`, `<records>`,
  `<request>`), neutralización de esas etiquetas dentro del texto no confiable, y
  serialización JSON no falsificable de los registros de usuario.
- **Minimización de PII**: al proveedor externo solo se envía el dominio del
  email, no la dirección completa (ver sección 4).
- **Rate limiting propio** (`@nestjs/throttler`) sobre `/api/ai/*`, con un
  limitador **dedicado y más estricto para `/ingest`**, además del borde del
  gateway.
- **Anti-DoS de ingesta**: límites por documento (`AI_MAX_DOCUMENTS`=20), por
  texto (20.000 chars en el DTO) y un **tope agregado de chunks por petición**
  (`AI_MAX_CHUNKS_PER_REQUEST`); se rechaza antes de invocar el pipeline de
  embeddings (que corre en el event loop).
- **Reintentos + backoff con jitter ante 429 de Claude**: `claude-llm-client.ts`
  reintenta con backoff exponencial + jitter (honra `retry-after`) hasta
  `ANTHROPIC_MAX_RETRIES` y, si se agota, devuelve `LlmRateLimitedError` → 429.
  Timeouts, 5xx y errores de conexión → `LlmUnavailableError` → 503.
- **API key nunca expuesta**: solo se lee de `ANTHROPIC_API_KEY`, queda capturada
  en el closure del factory del SDK y los headers `authorization`/`cookie` se
  redactan en el logger. Nunca se loguea ni se devuelve.
- **Qdrant fail-closed en producción**: si `NODE_ENV=production` y falta
  `QDRANT_API_KEY`, el arranque falla. En dev es opcional. No exponer el puerto
  de Qdrant fuera de la red `backend`. Los detalles internos de error de Qdrant
  se registran en el log del servidor pero **no** se devuelven al cliente (503
  genérico). `ensureCollection` valida que la dimensión de una colección
  existente coincida con la del modelo.
- **Allowlist de modelo de embeddings**: `AI_EMBEDDING_MODEL` debe pertenecer a
  una lista blanca; un valor fuera de ella aborta el arranque (evita cargar
  pesos/fuentes no confiables por la cadena de `@xenova/transformers`).
- **JWT fail-closed**: verificación local (HS256 dev / RS256 objetivo), algoritmo
  fijado, `iss`/`aud`/`exp` validados, se rechazan refresh tokens.
- **Validación estricta** de entrada (`ValidationPipe` whitelist + límites en los
  DTOs) y tamaño de body acotado.

### Estado de dependencias y actualizaciones pendientes (coordinadas)

- `npm audit` reporta vulnerabilidades, la mayoría en **dependencias de
  desarrollo/build** (`@nestjs/cli`, `@angular-devkit/*`, `webpack`, `tmp`,
  `inquirer`) y en la cadena de **embeddings** (`@xenova/transformers` →
  `onnx-proto`/`protobufjs` (crítico), `sharp`/libvips (alto)).
- **No** se aplica `npm audit fix --force`: degradaría `@xenova/transformers` a
  1.4.2 (breaking) y forzaría `@nestjs/cli` v11.
- **Mitigación en el interín**: los embeddings corren **localmente** con un
  modelo de una **allowlist** (no se procesa protobuf de fuentes no confiables),
  y `sharp`/libvips no se usa en el camino de texto de all-MiniLM.
- **Pendiente coordinado**: (1) upgrade de `@xenova/transformers` o migración a
  `@huggingface/transformers`; (2) bump de **Nest v10 → v11** (diferido a una
  actualización coordinada de todo el monorepo). Ver también el estado de audit
  reportado por el pipeline.

---

## 7. Configuración (variables de entorno)

Definidas en la raíz `.env.example`. Las principales:

| Variable | Def. | Descripción |
|---|---|---|
| `ANTHROPIC_API_KEY` | — | API key de Claude (obligatoria en runtime) |
| `ANTHROPIC_MODEL` | `claude-opus-4-8` | Model id de Claude |
| `ANTHROPIC_MAX_TOKENS` | `1024` | Tope de tokens de salida |
| `ANTHROPIC_MAX_RETRIES` | `2` | Reintentos ante 429 |
| `QDRANT_URL` | `http://qdrant:6333` | Endpoint de Qdrant |
| `QDRANT_COLLECTION` | `knowledge_base` | Colección de vectores |
| `QDRANT_API_KEY` | — | Key de Qdrant; **obligatoria en producción** |
| `AI_EMBEDDING_MODEL` | `Xenova/all-MiniLM-L6-v2` | Modelo de embeddings (allowlist) |
| `AI_EMBEDDING_DIM` | `384` | Dimensión de los vectores |
| `AI_INGEST_ROLES` | `admin` | Roles autorizados a ingestar (curador) |
| `AI_MAX_DOCUMENTS` | `20` | Máx. documentos por ingesta (anti-DoS) |
| `AI_MAX_CHUNKS_PER_REQUEST` | `500` | Máx. chunks agregados por ingesta |
| `AI_INGEST_THROTTLE_TTL` / `AI_INGEST_THROTTLE_LIMIT` | `60` / `5` | Throttle de /ingest |
| `AI_RAG_TOP_K` | `5` | Fragmentos recuperados |
| `AI_RAG_MIN_SCORE` | `0.3` | Score mínimo de relevancia |
| `AI_RAG_MAX_CONTEXT_CHARS` | `6000` | Presupuesto de contexto |
| `USER_SERVICE_URL` | `http://user-service:3000` | URL interna de user-service |
| `AI_THROTTLE_TTL` / `AI_THROTTLE_LIMIT` | `60` / `20` | Rate limiting general |
| `AI_INPUT_COST_PER_MTOK` / `AI_OUTPUT_COST_PER_MTOK` | `5` / `25` | Precios (USD/1M tok) |

---

## 8. Cómo ejecutar y testear

```bash
# Instalar dependencias
npm install

# Compilar
npm run build

# Tests + cobertura (umbral 70% en package.json; mockea Claude, embeddings y Qdrant)
npm test -- --coverage

# Arranque local (requiere Qdrant y las vars de entorno)
npm run start:dev
```

Con Docker Compose (desde la raíz del repo):

```bash
docker compose up -d qdrant user-service ai-service
```

Los tests **no requieren API key real**: el cliente de Claude, el modelo de
embeddings y Qdrant se sustituyen por dobles a través de sus puertos, de modo que
son deterministas.
