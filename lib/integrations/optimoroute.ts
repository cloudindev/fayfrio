import { z } from "zod";
import {
  chunk,
  defaultDeps,
  type HttpDeps,
  IntegrationError,
  mapLimit,
  requestJson,
} from "@/lib/integrations/http";
import type { OptimoDriverDay, OptimoRouteClient } from "@/lib/integrations/types";
import { minutesInMadrid } from "@/lib/dates";

const BASE = "https://api.optimoroute.com/v1";

const stopSchema = z.looseObject({
  stopNumber: z.number().nullish(),
  orderNo: z.string().nullish(),
  id: z.string().nullish(),
  type: z.string().nullish(),
  scheduledAt: z.string().nullish(),
  scheduledAtDt: z.string().nullish(),
});
const routeSchema = z.looseObject({
  driverExternalId: z.string().nullish(),
  driverSerial: z.string().nullish(),
  driverName: z.string().nullish(),
  vehicleRegistration: z.string().nullish(),
  vehicleLabel: z.string().nullish(),
  stops: z.array(stopSchema).default([]),
});
export const routesResponseSchema = z.looseObject({
  success: z.boolean(),
  code: z.string().nullish(),
  message: z.string().nullish(),
  routes: z.array(routeSchema).default([]),
});
const timeSchema = z.looseObject({ unixTimestamp: z.number().nullish() }).nullish();
export const completionResponseSchema = z.looseObject({
  success: z.boolean(),
  code: z.string().nullish(),
  orders: z
    .array(
      z.looseObject({
        success: z.boolean().nullish(),
        id: z.string().nullish(),
        orderNo: z.string().nullish(),
        data: z
          .looseObject({
            status: z.string().nullish(),
            startTime: timeSchema,
            endTime: timeSchema,
            form: z.looseObject({ note: z.string().nullish() }).nullish(),
          })
          .nullish(),
      }),
    )
    .default([]),
});
export type RoutesResponse = z.infer<typeof routesResponseSchema>;
export type CompletionResponse = z.infer<typeof completionResponseSchema>;

const orderKey = (o: { id?: string | null; orderNo?: string | null }) =>
  o.id ? `id:${o.id}` : o.orderNo ? `no:${o.orderNo}` : null;

/** "2026-03-02 14:30:00" (hora local de la cuenta, Madrid) → minutos desde las 00:00 del día. */
export function localDtToMinutes(dt: string, date: string): number | null {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})/.exec(dt);
  if (!m) return null;
  const dayOffset = Math.round(
    (Date.parse(`${m[1]}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000,
  );
  return dayOffset * 1440 + Number(m[2]) * 60 + Number(m[3]);
}

/**
 * Deriva los datos del día de cada chofer a partir de las rutas y del detalle de los pedidos.
 * Función pura: se prueba con respuestas de ejemplo.
 */
export function deriveOptimoDay(
  date: string,
  routes: RoutesResponse,
  completion: CompletionResponse,
  serviceMinutes: number,
): OptimoDriverDay[] {
  const byOrder = new Map<string, NonNullable<CompletionResponse["orders"][number]["data"]>>();
  for (const o of completion.orders) {
    const k = orderKey(o);
    if (k && o.data) byOrder.set(k, o.data);
  }
  const out = new Map<string, OptimoDriverDay>();
  for (const r of routes.routes) {
    const driverKey = r.driverSerial || r.driverExternalId;
    if (!driverKey) continue;
    const deliveries = r.stops.filter((s) => !s.type);
    let pending = 0;
    const reasons: string[] = [];
    let actualEnd: number | null = null;
    for (const s of deliveries) {
      const data =
        byOrder.get(orderKey(s) ?? "") ?? (s.orderNo ? byOrder.get(`no:${s.orderNo}`) : undefined);
      if (data?.status !== "success") {
        pending++;
        const note = data?.form?.note?.trim();
        if (note) reasons.push(`${s.orderNo ?? s.id ?? "?"}: ${note}`);
      }
      const end = data?.endTime?.unixTimestamp;
      if (data?.status === "success" && end) {
        const mins = minutesInMadrid(new Date(end * 1000), date);
        actualEnd = actualEnd === null ? mins : Math.max(actualEnd, mins);
      }
    }
    const last = deliveries
      .map((s) => (s.scheduledAtDt ? localDtToMinutes(s.scheduledAtDt, date) : null))
      .filter((x): x is number => x !== null);
    const plannedEnd = last.length ? Math.max(...last) + serviceMinutes : null;
    const prev = out.get(driverKey);
    // Un chofer con varias rutas en el día: se suman entregas y se toma el último fin.
    out.set(driverKey, {
      driverKey,
      driverName: r.driverName ?? null,
      vehicleKey: r.vehicleRegistration || r.vehicleLabel || prev?.vehicleKey || null,
      deliveries: (prev?.deliveries ?? 0) + deliveries.length,
      pendingDeliveries: (prev?.pendingDeliveries ?? 0) + pending,
      pendingReasons: [prev?.pendingReasons, ...reasons].filter(Boolean).join(" · ") || null,
      plannedEndMinutes: maxNullable(prev?.plannedEndMinutes ?? null, plannedEnd),
      actualEndMinutes: maxNullable(prev?.actualEndMinutes ?? null, actualEnd),
    });
  }
  return [...out.values()];
}
const maxNullable = (a: number | null, b: number | null) =>
  a === null ? b : b === null ? a : Math.max(a, b);

const isTooMany = (json: unknown) =>
  (json as { code?: string } | null)?.code === "ERR_TOO_MANY_CONNECTIONS";

export function createOptimoRouteClient(
  apiKey: string,
  deps: HttpDeps = defaultDeps,
): OptimoRouteClient {
  const url = (method: string, params: Record<string, string> = {}) =>
    `${BASE}/${method}?${new URLSearchParams({ key: apiKey, ...params })}`;
  const check = <T extends { success: boolean; code?: string | null; message?: string | null }>(
    label: string,
    r: T,
  ): T => {
    if (!r.success)
      throw new IntegrationError(
        `${label}: ${r.code ?? "error"}${r.message ? ` (${r.message})` : ""}`,
      );
    return r;
  };
  const getRoutes = async (date: string) =>
    check(
      "OptimoRoute get_routes",
      routesResponseSchema.parse(
        await requestJson(
          url("get_routes", { date }),
          { label: "OptimoRoute get_routes", retryOn: isTooMany },
          deps,
        ),
      ),
    );

  return {
    async ping() {
      await getRoutes(new Date().toISOString().slice(0, 10));
    },
    async getDay(date, { serviceMinutes }) {
      const routes = await getRoutes(date);
      const ids = routes.routes
        .flatMap((r) =>
          r.stops
            .filter((s) => !s.type)
            .map((s) => (s.id ? { id: s.id } : s.orderNo ? { orderNo: s.orderNo } : null)),
        )
        .filter((x) => x !== null);
      const batches = await mapLimit(chunk(ids, 500), 3, async (orders) =>
        check(
          "OptimoRoute get_completion_details",
          completionResponseSchema.parse(
            await requestJson(
              url("get_completion_details"),
              {
                method: "POST",
                body: { orders },
                label: "OptimoRoute get_completion_details",
                retryOn: isTooMany,
              },
              deps,
            ),
          ),
        ),
      );
      const completion: CompletionResponse = {
        success: true,
        orders: batches.flatMap((b) => b.orders),
      };
      return deriveOptimoDay(date, routes, completion, serviceMinutes);
    },
  };
}
