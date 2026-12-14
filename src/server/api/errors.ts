/**
 * Typed application errors → uniform JSON error shape:
 *   { success: false, error, code, statusCode, timestamp }
 */
export type ErrorCode =
  | "bad_request"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "validation_failed"
  | "rate_limited"
  | "internal";

const STATUS: Record<ErrorCode, number> = {
  bad_request: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  validation_failed: 422,
  rate_limited: 429,
  internal: 500,
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = STATUS[code];
    this.details = details;
  }

  static badRequest(msg: string, details?: unknown) {
    return new AppError("bad_request", msg, details);
  }
  static unauthorized(msg = "Unauthorized") {
    return new AppError("unauthorized", msg);
  }
  static forbidden(msg = "Forbidden") {
    return new AppError("forbidden", msg);
  }
  static notFound(entity: string) {
    return new AppError("not_found", `${entity} not found`);
  }
  static conflict(msg: string, details?: unknown) {
    return new AppError("conflict", msg, details);
  }
  static validation(details: unknown) {
    return new AppError("validation_failed", "Validation failed", details);
  }
}

export function toErrorResponse(err: unknown): { body: object; status: number } {
  if (err instanceof AppError) {
    return {
      status: err.statusCode,
      body: {
        success: false,
        error: err.message,
        code: err.code,
        details: err.details,
        statusCode: err.statusCode,
        timestamp: new Date().toISOString(),
      },
    };
  }
  // Unknown error — never leak internals.
  console.error("[api] unhandled error:", err);
  return {
    status: 500,
    body: {
      success: false,
      error: "Internal server error",
      code: "internal",
      statusCode: 500,
      timestamp: new Date().toISOString(),
    },
  };
}
