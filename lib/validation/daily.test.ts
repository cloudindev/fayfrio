import { describe, expect, it } from "vitest";
import { dailyReportSchema } from "@/lib/validation/daily";

const valid = {
  driverId: "d1",
  date: "2026-12-14",
  worked: true,
  truckId: "t1",
  deliveries: 20,
  pendingDeliveries: 2,
  justifiedPendingDeliveries: 1,
  transitType: "CITY",
  zone: "ORIENTE",
  loadingMinutes: 45,
  platformExcessMinutes: null,
  unloadingMinutes: null,
  plannedEndMinutes: 1080,
  actualEndMinutes: 1500,
  overtimeMinutes: 0,
  notes: null,
  reason: null,
  manual: [
    { kpi: "APPS", status: "INCIDENT", incidents: 1, note: "No fichó en la app", photoKey: null },
  ],
};

const messages = (v: unknown) => {
  const r = dailyReportSchema.safeParse(v);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe("parte diario", () => {
  it("acepta un parte válido", () => {
    expect(dailyReportSchema.parse(valid).manual).toHaveLength(1);
  });

  it("valida pendientes y justificadas", () => {
    expect(messages({ ...valid, justifiedPendingDeliveries: 3 })).toContain(
      "No puede haber más justificadas que pendientes",
    );
    expect(messages({ ...valid, pendingDeliveries: 25, justifiedPendingDeliveries: 0 })).toContain(
      "No puede haber más pendientes que entregas",
    );
  });

  it("una incidencia necesita al menos 1 y no se repiten KPIs", () => {
    expect(messages({ ...valid, manual: [{ ...valid.manual[0], incidents: 0 }] })).toContain(
      "Indica al menos 1 incidencia",
    );
    expect(messages({ ...valid, manual: [valid.manual[0], valid.manual[0]] })).toContain(
      "KPI repetido",
    );
  });

  it("rechaza negativos, decimales y fotos con rutas raras", () => {
    expect(messages({ ...valid, deliveries: -1 })).toContain("No puede ser negativo");
    expect(messages({ ...valid, loadingMinutes: 1.5 })).toContain("Debe ser un número entero");
    for (const photoKey of [
      "../../etc/passwd",
      "incidencias/../../etc/passwd",
      "incidencias/2026-12/x.jpg",
      "incidencias/2026-12/abcdefghijklmnop.exe",
    ]) {
      expect(messages({ ...valid, manual: [{ ...valid.manual[0], photoKey }] })).toContain(
        "Foto inválida",
      );
    }
    expect(
      messages({
        ...valid,
        manual: [{ ...valid.manual[0], photoKey: "incidencias/2026-12/abcdefghijklmnop1234.jpg" }],
      }),
    ).toEqual([]);
  });
});
