/**
 * Cliente HTTP para las integraciones: timeout, reintentos con espera exponencial (429, 5xx,
 * errores de red y errores "reintentar" del propio proveedor) y errores legibles.
 * `fetch` y `sleep` se inyectan para poder probarlo sin red.
 */
export class IntegrationError extends Error {
  constructor(
    message: string,
    readonly status: number | null = null,
    readonly retryable = false,
  ) {
    super(message);
    this.name = "IntegrationError";
  }
}

export interface HttpDeps {
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
}
export const defaultDeps: HttpDeps = {
  fetch: (...args) => fetch(...args),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};

export interface RequestOptions {
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
  retries?: number;
  /** Decide si una respuesta 200 es en realidad un error reintentable (p. ej. ERR_TOO_MANY_CONNECTIONS). */
  retryOn?: (json: unknown) => boolean;
  /** Para los mensajes de error: no incluye la URL (puede llevar la clave en la query). */
  label: string;
}

export async function requestJson(
  url: string,
  opts: RequestOptions,
  deps: HttpDeps = defaultDeps,
): Promise<unknown> {
  const retries = opts.retries ?? 3;
  let lastError: IntegrationError | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0)
      await deps.sleep(
        Math.min(30_000, 500 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 250),
      );
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 20_000);
    try {
      const res = await deps.fetch(url, {
        method: opts.method ?? "GET",
        headers: {
          Accept: "application/json",
          ...(opts.body ? { "Content-Type": "application/json" } : {}),
          ...opts.headers,
        },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        signal: controller.signal,
        cache: "no-store",
      });
      if (res.status === 429 || res.status >= 500) {
        lastError = new IntegrationError(`${opts.label}: HTTP ${res.status}`, res.status, true);
        continue;
      }
      if (res.status === 401 || res.status === 403) {
        throw new IntegrationError(
          `${opts.label}: credenciales no válidas (HTTP ${res.status})`,
          res.status,
        );
      }
      if (!res.ok) throw new IntegrationError(`${opts.label}: HTTP ${res.status}`, res.status);
      const json: unknown = await res.json().catch(() => {
        throw new IntegrationError(`${opts.label}: respuesta no es JSON`, res.status);
      });
      if (opts.retryOn?.(json)) {
        lastError = new IntegrationError(
          `${opts.label}: el proveedor pide reintentar`,
          res.status,
          true,
        );
        continue;
      }
      return json;
    } catch (e) {
      if (e instanceof IntegrationError && !e.retryable) throw e;
      lastError =
        e instanceof IntegrationError
          ? e
          : new IntegrationError(
              `${opts.label}: ${e instanceof Error && e.name === "AbortError" ? "tiempo de espera agotado" : "error de red"}`,
              null,
              true,
            );
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError ?? new IntegrationError(`${opts.label}: error desconocido`);
}

/** Ejecuta tareas con un máximo de `limit` en paralelo (OptimoRoute admite 5 conexiones). */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  });
  await Promise.all(workers);
  return out;
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
