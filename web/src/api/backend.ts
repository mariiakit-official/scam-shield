// The browser's only door to the server. Every call goes to /api on our own server, carries the
// httpOnly session cookie, and the server checks who you are (and your company role) on every request.

export class ApiError extends Error {
  code: string;
  status: number;
  details: Record<string, unknown> | null;
  constructor(code: string, status = 0, details: Record<string, unknown> | null = null) {
    super(code);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const TIMEOUT_MS = 90_000;

/** JSON request to the API. Throws ApiError with the server's error code. */
export async function request<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: body !== undefined ? { "content-type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
  } catch (e) {
    throw new ApiError((e as Error)?.name === "AbortError" ? "timeout" : "network", 0);
  } finally {
    clearTimeout(timer);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(typeof json?.error === "string" ? json.error : res.status === 401 ? "unauthenticated" : "network", res.status, json?.details ?? null);
  return json as T;
}

async function call<T = any>(workspace: "business" | "personal", action: string, params: Record<string, unknown> = {}): Promise<T> {
  const body = await request<{ data: T }>("POST", `/api/${workspace}`, { action, params });
  return body.data;
}

export const businessApi = <T = any>(action: string, params: Record<string, unknown> = {}) => call<T>("business", action, params);
export const personalApi = <T = any>(action: string, params: Record<string, unknown> = {}) => call<T>("personal", action, params);

type Translate = (key: string, params?: Record<string, string | number>) => string;

/** Translate an ApiError into a user-facing localized message. */
export function errorMessage(t: Translate, e: unknown): string {
  const err = e as Partial<ApiError> | null;
  const code = err?.code || "network";
  const details = (err?.details ?? {}) as Record<string, any>;
  if (code === "validation" && details.field) {
    const specific = t(`errors.validation.${details.field}.${details.reason}`);
    if (!specific.startsWith("errors.")) return specific;
    return t("errors.validation");
  }
  const params = { orgs: (details.organizations || []).join(", "), permission: details.permission || "" };
  const msg = t(`errors.${code}`, params);
  return msg.startsWith("errors.") ? t("errors.internal") : msg;
}
