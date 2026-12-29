/** JSON response. API responses are never cached by CloudFront or browsers. */
export function json(statusCode, body, cookies) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
    ...(cookies?.length ? { cookies } : {}),
    body: JSON.stringify(body),
  };
}

export const ok = (body = {}, statusCode = 200) => json(statusCode, { success: true, ...body });

export function error(statusCode, message, cookies) {
  return json(statusCode, { success: false, message }, cookies);
}

export class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}
