import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';

export type Response = APIGatewayProxyStructuredResultV2;

/** JSON response. API responses are never cached by CloudFront or browsers. */
export function json(statusCode: number, body: unknown, cookies?: string[]): Response {
  return {
    statusCode,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
    ...(cookies?.length ? { cookies } : {}),
    body: JSON.stringify(body),
  };
}

export const ok = (body: Record<string, unknown> = {}, statusCode = 200) => json(statusCode, { success: true, ...body });

export function error(statusCode: number, message: string, cookies?: string[]): Response {
  return json(statusCode, { success: false, message }, cookies);
}

export class HttpError extends Error {
  constructor(readonly statusCode: number, message: string) { super(message); }
}
