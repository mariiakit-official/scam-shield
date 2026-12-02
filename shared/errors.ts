// Typed application errors shared by backend functions and the in-browser test backend.
// `code` is a stable machine key the UI translates (errors.<code>); `status` is the HTTP status.

export class AppError extends Error {
  code: string;
  status: number;
  details?: Record<string, unknown>;
  constructor(code: string, status = 400, details?: Record<string, unknown>) {
    super(code);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export const unauthenticated = () => new AppError("unauthenticated", 401);
// Not-found is returned for both "missing" and "not yours" so that IDs from other
// tenants cannot be probed (no existence oracle).
export const notFound = () => new AppError("not_found", 404);
export const forbidden = (perm?: string) => new AppError("forbidden", 403, perm ? { permission: perm } : undefined);
export const invalid = (field: string, reason = "invalid") => new AppError("validation", 422, { field, reason });

export function toErrorResponse(e: unknown) {
  if (e instanceof AppError) {
    return { status: e.status, body: { error: e.code, details: e.details ?? null } };
  }
  // Never leak internal error messages / stack traces to clients.
  return { status: 500, body: { error: "internal", details: null } };
}
