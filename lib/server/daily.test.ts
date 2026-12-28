import { beforeEach, describe, expect, it, vi } from "vitest";

const flags = vi.hoisted(() => ({
  driverPortalEnabled: true,
  driverSelfReportEnabled: true,
  plannedEndServiceMinutes: 15,
}));
vi.mock("@/lib/server/settings", () => ({ getFeatureFlags: async () => ({ ...flags }) }));

const { editableByDriver, isSelfReported, saveOwnDailyReport } = await import("./daily");
const { DomainError, ForbiddenError } = await import("@/lib/errors");

const DRIVER_USER = "user-chofer";
const actor = { id: DRIVER_USER, email: "chofer@fayfrio.local" };
const report = (date: string) => ({
  driverId: "otro-chofer",
  date,
  worked: true,
  truckId: null,
  deliveries: null,
  pendingDeliveries: null,
  justifiedPendingDeliveries: null,
  transitType: null,
  zone: null,
  loadingMinutes: null,
  platformExcessMinutes: null,
  unloadingMinutes: null,
  plannedEndMinutes: null,
  actualEndMinutes: null,
  overtimeMinutes: null,
  notes: null,
  reason: null,
  manual: [],
});

describe("autoevaluación del chofer", () => {
  beforeEach(() => {
    flags.driverPortalEnabled = true;
    flags.driverSelfReportEnabled = true;
  });

  it("puede editar mientras la oficina no haya guardado el parte", () => {
    expect(editableByDriver(null, DRIVER_USER)).toBe(true);
    // Solo sincronizado (sin revisar).
    expect(editableByDriver({ reviewedAt: null, reviewedById: null }, DRIVER_USER)).toBe(true);
    // Lo guardó él mismo.
    expect(
      editableByDriver({ reviewedAt: new Date(), reviewedById: DRIVER_USER }, DRIVER_USER),
    ).toBe(true);
    // Lo guardó el jefe de tráfico (o el seed / un script del sistema).
    expect(
      editableByDriver({ reviewedAt: new Date(), reviewedById: "user-trafico" }, DRIVER_USER),
    ).toBe(false);
    expect(editableByDriver({ reviewedAt: new Date(), reviewedById: null }, DRIVER_USER)).toBe(
      false,
    );
  });

  it("marca como autoevaluado solo lo que guardó el propio chofer", () => {
    expect(isSelfReported({ reviewedById: DRIVER_USER }, DRIVER_USER)).toBe(true);
    expect(isSelfReported({ reviewedById: "user-trafico" }, DRIVER_USER)).toBe(false);
    expect(isSelfReported({ reviewedById: null }, DRIVER_USER)).toBe(false);
    expect(isSelfReported({ reviewedById: DRIVER_USER }, null)).toBe(false);
    expect(isSelfReported(null, DRIVER_USER)).toBe(false);
  });

  it("rechaza guardar si la autoevaluación o la vista «Mi mes» están desactivadas", async () => {
    flags.driverSelfReportEnabled = false;
    await expect(saveOwnDailyReport(actor, "chofer-1", report("2026-01-05"))).rejects.toThrow(
      ForbiddenError,
    );
    flags.driverSelfReportEnabled = true;
    flags.driverPortalEnabled = false;
    await expect(saveOwnDailyReport(actor, "chofer-1", report("2026-01-05"))).rejects.toThrow(
      ForbiddenError,
    );
  });

  it("rechaza días futuros", async () => {
    await expect(saveOwnDailyReport(actor, "chofer-1", report("2999-01-01"))).rejects.toThrow(
      DomainError,
    );
  });
});
