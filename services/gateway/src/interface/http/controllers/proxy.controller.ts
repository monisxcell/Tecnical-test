import { All, Controller, Inject, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { UpstreamResponse } from '../../../application/ports/http-client.port';
import { ProxyRequestUseCase } from '../../../application/use-cases/proxy-request.use-case';
import {
  APP_CONFIG,
  AppConfig,
} from '../../../infrastructure/config/configuration';
import { RouteNotFoundError } from '../../../domain/errors/gateway-error';
import { buildDownstreamHeaders } from '../proxy-headers';
import { clientIpOf, traceIdOf } from '../request-context';
import { normalizePath } from '../routing/normalize-path';
import { resolveRoute } from '../routing/route-resolver';

/** Request augmented with the raw body captured by the JSON body parser. */
type RawBodyRequest = Request & { rawBody?: Buffer };

/**
 * Response headers safe to relay back to the client (end-to-end only).
 * `set-cookie` is handled separately (it can be a list). Includes `etag` and
 * common pagination headers so downstream caching/paging stays transparent.
 */
const RELAYABLE_RESPONSE_HEADERS = [
  'content-type',
  'location',
  'www-authenticate',
  'cache-control',
  'etag',
  'last-modified',
  'content-language',
  'x-total-count',
  'x-page',
  'x-per-page',
  'link',
];

const BODYLESS_METHODS = new Set(['GET', 'HEAD']);

/**
 * Transparent reverse proxy for `/api/*`. Resolves the target service from the
 * path, forwards the request (preserving `Authorization`, injecting correlation
 * headers) through the resilience pipeline (timeout + retries + circuit breaker
 * in {@link ProxyRequestUseCase}) and relays the downstream response.
 *
 * This controller holds no business logic — it only adapts HTTP transport to the
 * proxy use case. The `/api/bff/*` prefix is served by the aggregator controller
 * registered ahead of this catch-all.
 */
@Controller()
export class ProxyController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly proxy: ProxyRequestUseCase,
  ) {}

  @All('api/*')
  async handle(
    @Req() request: RawBodyRequest,
    @Res() response: Response,
  ): Promise<void> {
    // Route on the same normalized path the edge guard used for its public check.
    const path = normalizePath(request.originalUrl ?? request.url);
    const route = resolveRoute(path, this.config.services);
    if (!route) {
      throw new RouteNotFoundError(path);
    }

    const traceId = traceIdOf(request);
    const method = request.method.toUpperCase();
    const rawBody = request.rawBody;
    const forwardBody =
      !BODYLESS_METHODS.has(method) && rawBody && rawBody.length > 0
        ? rawBody
        : undefined;

    const headers = buildDownstreamHeaders(request.headers, {
      traceId,
      clientIp: clientIpOf(request),
      contentLength: forwardBody?.length,
    });

    const upstream = await this.proxy.execute({
      service: route.service,
      method,
      url: `${route.baseUrl}${request.originalUrl}`,
      headers,
      body: forwardBody,
      timeoutMs: this.config.http.timeoutMs,
      retries: this.config.http.retries,
      retryBackoffMs: this.config.http.retryBackoffMs,
    });

    this.relay(response, upstream, traceId);
  }

  private relay(
    response: Response,
    upstream: UpstreamResponse,
    traceId: string,
  ): void {
    response.status(upstream.status);
    for (const name of RELAYABLE_RESPONSE_HEADERS) {
      const value = upstream.headers[name];
      if (value) {
        response.setHeader(name, value);
      }
    }
    // Relay every Set-Cookie individually (e.g. an httpOnly refresh-token cookie
    // from auth-service) so cookie-based flows are not broken by the proxy.
    if (upstream.setCookies && upstream.setCookies.length > 0) {
      response.setHeader('set-cookie', upstream.setCookies);
    }
    response.setHeader('x-request-id', traceId);
    response.send(upstream.body);
  }
}
