import { describe, expect, it, vi } from "vitest";
import {
  chunk,
  IntegrationError,
  mapLimit,
  requestJson,
  type HttpDeps,
} from "@/lib/integrations/http";
import { createMockOptimoRoute, createMockSesame } from "@/lib/integrations/mock";
import {
  createOptimoRouteClient,
  deriveOptimoDay,
  localDtToMinutes,
  routesResponseSchema,
  completionResponseSchema,
} from "@/lib/integrations/optimoroute";
import { createSesameClient, overtimeMinutes } from "@/lib/integrations/sesame";
import { minutesInMadrid } from "@/lib/dates";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
function deps(
  responses: Array<Response | Error>,
): HttpDeps & { calls: Array<{ url: string; init?: RequestInit }> } {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  return {
    calls,
    sleep: async () => {},
    fetch: (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      const next = responses.shift();
      if (!next) throw new Error("sin más respuestas");
      if (next instanceof Error) throw next;
      return next;
    }) as typeof fetch,
  };
}

describe("requestJson", () => {
  it("reintenta 429/5xx y errores de red, y devuelve el JSON", async () => {
    const d = deps([json({}, 429), json({}, 503), new TypeError("net"), json({ ok: 1 })]);
    await expect(requestJson("https://x", { label: "T" }, d)).resolves.toEqual({ ok: 1 });
    expect(d.calls).toHaveLength(4);
  });
  it("no reintenta credenciales inválidas", async () => {
    const d = deps([json({}, 401)]);
    await expect(requestJson("https://x", { label: "T" }, d)).rejects.toThrow(
      "credenciales no válidas",
    );
    expect(d.calls).toHaveLength(1);
  });
  it("no reintenta 4xx y no filtra la URL en el error", async () => {
    const d = deps([json({}, 400)]);
    const err = await requestJson("https://x?key=SECRETO", { label: "T" }, d).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(IntegrationError);
    expect(String((err as Error).message)).not.toContain("SECRETO");
  });
  it("se rinde tras agotar los reintentos", async () => {
    const d = deps([json({}, 500), json({}, 500)]);
    await expect(requestJson("https://x", { label: "T", retries: 1 }, d)).rejects.toThrow(
      "HTTP 500",
    );
  });
  it("reintenta cuando retryOn lo pide", async () => {
    const d = deps([json({ code: "ERR_TOO_MANY_CONNECTIONS" }), json({ success: true })]);
    await expect(
      requestJson(
        "https://x",
        {
          label: "T",
          retryOn: (j) => (j as { code?: string }).code === "ERR_TOO_MANY_CONNECTIONS",
        },
        d,
      ),
    ).resolves.toEqual({ success: true });
  });
  it("respuesta no JSON", async () => {
    const d = deps([new Response("<html>", { status: 200 })]);
    await expect(requestJson("https://x", { label: "T", retries: 0 }, d)).rejects.toThrow(
      "no es JSON",
    );
  });
});

describe("utilidades", () => {
  it("chunk y mapLimit respetan el orden y el límite", async () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    let active = 0;
    let max = 0;
    const out = await mapLimit([1, 2, 3, 4, 5, 6], 2, async (n) => {
      active++;
      max = Math.max(max, active);
      await new Promise((r) => setTimeout(r, 1));
      active--;
      return n * 2;
    });
    expect(out).toEqual([2, 4, 6, 8, 10, 12]);
    expect(max).toBeLessThanOrEqual(2);
  });
  it("localDtToMinutes y minutesInMadrid", () => {
    expect(localDtToMinutes("2026-03-02 14:30:00", "2026-03-02")).toBe(870);
    expect(localDtToMinutes("2026-03-03 00:15:00", "2026-03-02")).toBe(1455);
    expect(localDtToMinutes("basura", "2026-03-02")).toBeNull();
    // 13:05 UTC en invierno = 14:05 Madrid; en verano = 15:05.
    expect(minutesInMadrid(new Date("2026-01-15T13:05:00Z"), "2026-01-15")).toBe(14 * 60 + 5);
    expect(minutesInMadrid(new Date("2026-07-15T13:05:00Z"), "2026-07-15")).toBe(15 * 60 + 5);
    expect(minutesInMadrid(new Date("2026-07-15T23:30:00Z"), "2026-07-15")).toBe(1440 + 90);
  });
});

const routes = routesResponseSchema.parse({
  success: true,
  routes: [
    {
      driverSerial: "D1",
      driverName: "Ana",
      vehicleRegistration: "1234LBC",
      stops: [
        { stopNumber: 1, id: "a", orderNo: "A", scheduledAtDt: "2026-03-02 09:00:00" },
        { stopNumber: 2, type: "break", scheduledAtDt: "2026-03-02 12:00:00" },
        { stopNumber: 3, id: "b", orderNo: "B", scheduledAtDt: "2026-03-02 14:30:00" },
        { stopNumber: 4, type: "depot", scheduledAtDt: "2026-03-02 16:00:00" },
      ],
      extra: "campo nuevo ignorado",
    },
    {
      driverExternalId: "D2",
      vehicleLabel: "Furgo",
      stops: [{ id: "c", scheduledAtDt: "2026-03-02 10:00:00" }],
    },
    { driverSerial: null, stops: [] },
  ],
});
const completion = completionResponseSchema.parse({
  success: true,
  orders: [
    {
      success: true,
      id: "a",
      data: {
        status: "success",
        endTime: { unixTimestamp: Date.parse("2026-03-02T13:40:00Z") / 1000 },
      },
    },
    { success: true, id: "b", data: { status: "failed", form: { note: "Cliente cerrado" } } },
    {
      success: true,
      id: "c",
      data: {
        status: "success",
        endTime: { unixTimestamp: Date.parse("2026-03-02T09:20:00Z") / 1000 },
      },
    },
  ],
});

describe("deriveOptimoDay", () => {
  it("cuenta entregas sin pausas ni depósito, pendientes con motivo y horas de fin", () => {
    const [d1, d2] = deriveOptimoDay("2026-03-02", routes, completion, 15);
    expect(d1).toEqual({
      driverKey: "D1",
      driverName: "Ana",
      vehicleKey: "1234LBC",
      deliveries: 2,
      pendingDeliveries: 1,
      pendingReasons: "B: Cliente cerrado",
      plannedEndMinutes: 14 * 60 + 30 + 15,
      actualEndMinutes: 14 * 60 + 40,
    });
    expect(d2).toMatchObject({
      driverKey: "D2",
      vehicleKey: "Furgo",
      deliveries: 1,
      pendingDeliveries: 0,
      actualEndMinutes: 10 * 60 + 20,
    });
  });
  it("suma varias rutas del mismo chofer", () => {
    const two = routesResponseSchema.parse({
      success: true,
      routes: [
        routes.routes[0],
        {
          ...routes.routes[0],
          vehicleRegistration: null,
          stops: [{ id: "z", scheduledAtDt: "2026-03-02 18:00:00" }],
        },
      ],
    });
    const [d] = deriveOptimoDay("2026-03-02", two, completion, 0);
    expect(d).toMatchObject({
      deliveries: 3,
      pendingDeliveries: 2,
      plannedEndMinutes: 18 * 60,
      vehicleKey: "1234LBC",
    });
  });
});

describe("cliente OptimoRoute", () => {
  it("pide rutas y detalle de pedidos con la clave en la query", async () => {
    const d = deps([json(routes), json(completion)]);
    const client = createOptimoRouteClient("KEY123", d);
    const days = await client.getDay("2026-03-02", { serviceMinutes: 15 });
    expect(days).toHaveLength(2);
    expect(d.calls[0]!.url).toBe(
      "https://api.optimoroute.com/v1/get_routes?key=KEY123&date=2026-03-02",
    );
    expect(d.calls[1]!.init?.method).toBe("POST");
    expect(JSON.parse(String(d.calls[1]!.init?.body))).toEqual({
      orders: [{ id: "a" }, { id: "b" }, { id: "c" }],
    });
  });
  it("convierte success=false en error", async () => {
    const d = deps([json({ success: false, code: "AUTH_KEY_UNKNOWN" })]);
    await expect(createOptimoRouteClient("x", d).ping()).rejects.toThrow("AUTH_KEY_UNKNOWN");
  });
});

describe("cliente Sesame", () => {
  it("pagina empleados y usa el token Bearer", async () => {
    const d = deps([
      json({
        data: [{ id: "e1", firstName: "Ana", lastName: "G", email: "a@x", code: 7 }],
        meta: { currentPage: 1, lastPage: 2 },
      }),
      json({ data: [{ id: "e2" }], meta: { currentPage: 2, lastPage: 2 } }),
    ]);
    const list = await createSesameClient(
      "TOK",
      "https://api-eu1.sesametime.com/",
      d,
    ).listEmployees();
    expect(list).toEqual([
      { id: "e1", name: "Ana G", email: "a@x", code: "7" },
      { id: "e2", name: "e2", email: null, code: null },
    ]);
    expect((d.calls[0]!.init?.headers as Record<string, string>).Authorization).toBe("Bearer TOK");
    expect(d.calls[1]!.url).toContain("page=2");
  });
  it("horas trabajadas del día y horas extra", async () => {
    const d = deps([
      json({
        data: [{ employeeId: "e1", secondsWorked: 30600, secondsToWork: 28800 }],
        meta: { lastPage: 1 },
      }),
    ]);
    const rows = await createSesameClient("TOK", undefined, d).getWorkedHours("2026-03-02", ["e1"]);
    expect(d.calls[0]!.url).toContain("employeeIds%5Bin%5D=e1");
    expect(d.calls[0]!.url).toContain("from=2026-03-02&to=2026-03-02");
    expect(overtimeMinutes(rows[0]!)).toBe(30);
    expect(overtimeMinutes({ employeeId: "x", secondsWorked: 100, secondsToWork: 28800 })).toBe(0);
  });
  it("ping usa /core/v3/info", async () => {
    const d = deps([json({ data: {} })]);
    await createSesameClient("TOK", undefined, d).ping();
    expect(d.calls[0]!.url).toBe("https://api-eu1.sesametime.com/core/v3/info?");
  });
});

describe("mocks", () => {
  it("son deterministas y no trabajan en fin de semana", async () => {
    const or = createMockOptimoRoute([{ key: "D1", vehicleKey: "1234LBC" }]);
    const a = await or.getDay("2026-03-02", { serviceMinutes: 15 });
    const b = await or.getDay("2026-03-02", { serviceMinutes: 15 });
    expect(a).toEqual(b);
    expect(await or.getDay("2026-03-07", { serviceMinutes: 15 })).toEqual([]);
    const ses = createMockSesame();
    expect(await ses.getWorkedHours("2026-03-08", ["e1"])).toEqual([]);
    const [row] = await ses.getWorkedHours("2026-03-02", ["e1"]);
    expect(row!.secondsToWork).toBe(28800);
    await expect(or.ping()).resolves.toBeUndefined();
    await expect(ses.listEmployees()).resolves.toEqual([]);
    vi.restoreAllMocks();
  });
});
