import { NextResponse, type NextRequest } from "next/server";
import type { ApiErrorResponse, ApiSuccessResponse, PaginationMeta } from "@/types/api";
import { AppError, sanitizeError } from "@/lib/security/errors";
import { logger } from "@/lib/security/logger";
import { getOrCreateRequestId, REQUEST_ID_HEADER } from "@/lib/security/request-id";

export interface ApiSuccessOptions {
  status?: number;
  meta?: PaginationMeta;
  requestId?: string;
  headers?: HeadersInit;
}

export function apiSuccess<T>(
  data: T,
  options: ApiSuccessOptions = {}
): NextResponse<ApiSuccessResponse<T>> {
  const requestId = options.requestId ?? getOrCreateRequestId();
  const status = options.status ?? 200;

  const body: ApiSuccessResponse<T> = {
    success: true,
    data,
    ...(options.meta ? { meta: options.meta } : {}),
    requestId,
  };

  const response = NextResponse.json(body, { status, headers: options.headers });
  response.headers.set(REQUEST_ID_HEADER, requestId);
  return response;
}

export function apiError(
  error: unknown,
  options: { requestId?: string; headers?: HeadersInit } = {}
): NextResponse<ApiErrorResponse> {
  const requestId = options.requestId ?? getOrCreateRequestId();
  const sanitized = sanitizeError(error);

  if (!(error instanceof AppError) || !error.isOperational) {
    logger.error("Unhandled API error", {
      requestId,
      errorName: error instanceof Error ? error.name : "UnknownError",
      code: sanitized.code,
    });
  }

  const body: ApiErrorResponse = {
    success: false,
    error: {
      code: sanitized.code,
      message: sanitized.message,
      ...(sanitized.details ? { details: sanitized.details } : {}),
    },
    requestId,
  };

  const response = NextResponse.json(body, {
    status: sanitized.statusCode,
    headers: options.headers,
  });
  response.headers.set(REQUEST_ID_HEADER, requestId);
  return response;
}

export interface ApiHandlerContext<TParams = Record<string, string>> {
  requestId: string;
  params: Promise<TParams>;
}

export function withApiHandler<TParams = Record<string, string>>(
  handler: (
    request: NextRequest,
    context: ApiHandlerContext<TParams>
  ) => Promise<NextResponse>
): (
  request: NextRequest,
  routeContext: { params: Promise<TParams> }
) => Promise<NextResponse> {
  return async (request, routeContext) => {
    const requestId = getOrCreateRequestId(request.headers);
    const start = Date.now();

    try {
      const response = await handler(request, {
        requestId,
        params: routeContext.params,
      });
      response.headers.set(REQUEST_ID_HEADER, requestId);

      logger.info("API request completed", {
        requestId,
        method: request.method,
        path: request.nextUrl.pathname,
        status: response.status,
        durationMs: Date.now() - start,
      });

      return response;
    } catch (error: unknown) {
      const response = apiError(error, { requestId });

      logger.warn("API request failed", {
        requestId,
        method: request.method,
        path: request.nextUrl.pathname,
        status: response.status,
        durationMs: Date.now() - start,
      });

      return response;
    }
  };
}
