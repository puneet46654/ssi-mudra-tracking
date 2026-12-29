import { error, HttpError } from './http.js';

/**
 * @typedef {object} Request
 * @property {string} method
 * @property {string} path
 * @property {Record<string, string>} params
 * @property {Record<string, string>} query
 * @property {Record<string, string>} headers
 * @property {Record<string, unknown>} body Parsed JSON body; an empty object when absent or malformed.
 * @property {string[]} cookies
 */

/** Minimal method + path router. Patterns use `:name` segments, e.g. `/api/orders/:no/codes`. */
export class Router {
  routes = [];

  add(method, path, handler) {
    const names = [];
    const source = path.replace(/:([A-Za-z]+)/g, (_match, name) => { names.push(name); return '([^/]+)'; });
    this.routes.push({ method, pattern: new RegExp(`^${source}/?$`), names, handler });
    return this;
  }

  get(path, handler) { return this.add('GET', path, handler); }
  post(path, handler) { return this.add('POST', path, handler); }
  patch(path, handler) { return this.add('PATCH', path, handler); }
  delete(path, handler) { return this.add('DELETE', path, handler); }

  async handle(event) {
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

function decode(value) {
  try { return decodeURIComponent(value); } catch { throw new HttpError(400, 'The address is not valid.'); }
}

function jsonBody(event) {
  if (!event.body) return {};
  try {
    const text = event.isBase64Encoded
      ? new TextDecoder().decode(Uint8Array.from(atob(event.body), (c) => c.charCodeAt(0)))
      : event.body;
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}
