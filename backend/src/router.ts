import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { error, HttpError, type Response } from './http';

export type Request = {
  method: string;
  path: string;
  params: Record<string, string>;
  query: Record<string, string>;
  headers: Record<string, string>;
  /** Parsed JSON body; an empty object when absent or malformed. */
  body: Record<string, unknown>;
  cookies: string[];
};

export type Handler = (req: Request) => Promise<Response>;

type Route = { method: string; pattern: RegExp; names: string[]; handler: Handler };

/** Minimal method + path router. Patterns use `:name` segments, e.g. `/api/orders/:no/codes`. */
export class Router {
  private routes: Route[] = [];

  private add(method: string, path: string, handler: Handler): this {
    const names: string[] = [];
    const source = path.replace(/:([A-Za-z]+)/g, (_match, name: string) => { names.push(name); return '([^/]+)'; });
    this.routes.push({ method, pattern: new RegExp(`^${source}/?$`), names, handler });
    return this;
  }

  get(path: string, handler: Handler) { return this.add('GET', path, handler); }
  post(path: string, handler: Handler) { return this.add('POST', path, handler); }
  patch(path: string, handler: Handler) { return this.add('PATCH', path, handler); }
  delete(path: string, handler: Handler) { return this.add('DELETE', path, handler); }

  async handle(event: APIGatewayProxyEventV2): Promise<Response> {
    const method = event.requestContext.http.method;
    const path = event.rawPath;
    let pathMatched = false;
    for (const route of this.routes) {
      const match = route.pattern.exec(path);
      if (!match) continue;
      pathMatched = true;
      if (route.method !== method) continue;
      const headers = Object.fromEntries(Object.entries(event.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v ?? '']));
      return route.handler({
        method, path, headers,
        params: Object.fromEntries(route.names.map((name, i) => [name, decode(match[i + 1] ?? '')])),
        query: Object.fromEntries(Object.entries(event.queryStringParameters ?? {}).map(([k, v]) => [k, v ?? ''])),
        body: jsonBody(event),
        cookies: event.cookies ?? (headers.cookie ? headers.cookie.split(';') : []),
      });
    }
    return pathMatched ? error(405, 'Method not allowed.') : error(404, 'Not found.');
  }
}

function decode(value: string): string {
  try { return decodeURIComponent(value); } catch { throw new HttpError(400, 'The address is not valid.'); }
}

function jsonBody(event: APIGatewayProxyEventV2): Record<string, unknown> {
  if (!event.body) return {};
  try {
    const text = event.isBase64Encoded
      ? new TextDecoder().decode(Uint8Array.from(atob(event.body), (c) => c.charCodeAt(0)))
      : event.body;
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
  } catch {
    return {};
  }
}
