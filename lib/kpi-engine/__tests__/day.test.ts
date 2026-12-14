import { describe, expect, it } from "vitest";
import { computeDay, eur } from "../day";
import { KPI_KEYS } from "../types";
import { PERFECT_DAY_CENTS, config, makeDay } from "./helpers";

const D = 21;
const day = (overrides = {}, cfg = config()) => computeDay(makeDay(overrides), cfg, D);

describe("eur", () => {
  it("formatea céntimos", () => {
    expect(eur(142)).toBe("1,42 €");
    expect(eur(-19992)).toBe("-199,92 €");
    expect(eur(5)).toBe("0,05 €");
  });
});

describe("día completo", () => {
  it("un día perfecto suma todos los KPIs: 40,42 €", () => {
    const result = day();
    expect(result.totalCents).toBe(PERFECT_DAY_CENTS);
    expect(result.totalCents).toBe(4042);
    expect(result.penaltyCents).toBe(0);
    for (const kpi of KPI_KEYS) expect(result.cells[kpi].status).toBe("EARNED");
    expect(result.cells.TRUCK_TYPE.reason).toContain("19 palés");
  });

  it("un día no trabajado no suma ni resta", () => {
    const result = day({ worked: false });
    expect(result.totalCents).toBe(0);
    expect(result.worked).toBe(false);
    for (const kpi of KPI_KEYS) expect(result.cells[kpi].status).toBe("DISABLED");
  });

  it("un KPI desactivado no cuenta", () => {
    const result = day(
      {},
      config((c) => (c.kpis.ZONE.enabled = false)),
    );
    expect(result.cells.ZONE).toMatchObject({ status: "DISABLED", amountCents: 0 });
    expect(result.totalCents).toBe(PERFECT_DAY_CENTS - 476);
  });

  it("el total del día puede ser negativo salvo que haya suelo diario", () => {
    const bad = { overtimeMinutes: 600 }; // 40 tramos × 2,38 = −95,20 €
    expect(day(bad).totalCents).toBe(PERFECT_DAY_CENTS - 476 - 40 * 238);
    expect(
      day(
        bad,
        config((c) => (c.dailyFloorZero = true)),
      ).totalCents,
    ).toBe(0);
  });
});

describe("tipo de camión", () => {
  it.each([
    [8, 142],
    [10, 190],
    [15, 285],
    [18, 380],
    [19, 476],
  ])("%i palés → %i céntimos/día", (pallets, cents) => {
    expect(day({ truckPallets: pallets }).cells.TRUCK_TYPE.amountCents).toBe(cents);
  });

  it("sin camión o con un tamaño sin importe: sin datos", () => {
    expect(day({ truckPallets: null }).cells.TRUCK_TYPE.status).toBe("NO_DATA");
    expect(day({ truckPallets: 12 }).cells.TRUCK_TYPE).toMatchObject({
      status: "NO_DATA",
      amountCents: 0,
    });
  });
});

describe("nº de entregas: bordes de los tramos", () => {
  it.each([
    [0, 142],
    [9, 142],
    [10, 238],
    [15, 238],
    [16, 285],
    [20, 285],
    [21, 357],
    [25, 357],
    [26, 476], // ⚠️ la hoja dice ">26": el 26 entra en el último tramo
    [60, 476],
  ])("%i entregas → %i céntimos", (n, cents) => {
    expect(day({ deliveries: n }).cells.DELIVERIES.amountCents).toBe(cents);
  });

  it("0 € ese día si hay pendientes sin justificar", () => {
    const cell = day({ pendingDeliveries: 2, justifiedPendingDeliveries: 1 }).cells.DELIVERIES;
    expect(cell).toMatchObject({ status: "NOT_MET", amountCents: 0 });
    expect(cell.reason).toContain("1 entrega(s) pendiente(s) sin justificar");
  });

  it("las pendientes justificadas no penalizan", () => {
    expect(
      day({ pendingDeliveries: 2, justifiedPendingDeliveries: 2 }).cells.DELIVERIES.amountCents,
    ).toBe(476);
    expect(
      day({ pendingDeliveries: null, justifiedPendingDeliveries: null }).cells.DELIVERIES
        .amountCents,
    ).toBe(476);
  });

  it("la regla de pendientes se puede desactivar", () => {
    const cfg = config((c) => (c.kpis.DELIVERIES.zeroIfUnjustifiedPending = false));
    expect(day({ pendingDeliveries: 3 }, cfg).cells.DELIVERIES.amountCents).toBe(476);
  });

  it("sin nº de entregas: sin datos", () => {
    expect(day({ deliveries: null }).cells.DELIVERIES.status).toBe("NO_DATA");
  });
});

describe("KPIs manuales", () => {
  it("sin valorar: pendiente (no suma)", () => {
    const cell = day({ manual: {} }).cells.APPS;
    expect(cell).toMatchObject({ status: "PENDING", amountCents: 0 });
  });

  it("sin valorar cuenta como OK si así se configura", () => {
    const cell = day(
      { manual: {} },
      config((c) => (c.manualMissingAs = "OK")),
    ).cells.APPS;
    expect(cell).toMatchObject({ status: "EARNED", amountCents: 142 });
  });

  it("incidencia: no suma el día y resta 30 € por incidencia", () => {
    const cell = day({ manual: { APPS: { status: "INCIDENT", incidents: 2 } } }).cells.APPS;
    expect(cell).toMatchObject({ status: "PENALTY", amountCents: -6000 });
    expect(cell.reason).toBe("2 incidencia(s) × 30,00 € = -60,00 €");
  });

  it("una incidencia con 0 incidencias cuenta como 1", () => {
    const cell = day({ manual: { GOODS_INCIDENTS: { status: "INCIDENT", incidents: 0 } } }).cells
      .GOODS_INCIDENTS;
    expect(cell.amountCents).toBe(-3000);
  });

  it("cuidado del camión: la incidencia solo quita el importe del día (el golpe es un ajuste mensual)", () => {
    const cell = day({ manual: { TRUCK_CARE: { status: "INCIDENT", incidents: 1 } } }).cells
      .TRUCK_CARE;
    expect(cell).toMatchObject({ status: "NOT_MET", amountCents: 0 });
  });

  it("cuidado del camión OK suma 2,38 €", () => {
    expect(day().cells.TRUCK_CARE.amountCents).toBe(238);
  });
});

describe("tránsito ciudad / polígono", () => {
  it("polígono: 30 €/mes", () => {
    expect(day({ transitType: "INDUSTRIAL" }).cells.TRANSIT.amountCents).toBe(142);
  });

  it("ciudad: el mismo importe que el tipo de camión", () => {
    expect(day({ truckPallets: 8 }).cells.TRANSIT.amountCents).toBe(142);
    expect(day({ truckPallets: 18 }).cells.TRANSIT.amountCents).toBe(380);
    expect(day({ truckPallets: null }).cells.TRANSIT.status).toBe("NO_DATA");
  });

  it("ciudad con importe propio", () => {
    const cfg = config((c) => {
      c.kpis.TRANSIT.cityUsesTruckAmount = false;
      c.kpis.TRANSIT.cityMonthlyCents = 4000;
    });
    expect(day({}, cfg).cells.TRANSIT.amountCents).toBe(190);
  });

  it("sin tipo de tránsito: sin datos", () => {
    expect(day({ transitType: null }).cells.TRANSIT.status).toBe("NO_DATA");
  });
});

describe("carga en menos de 60′ / exceso en plataforma", () => {
  it("cumple si la carga dura menos de 60′", () => {
    expect(day({ loadingMinutes: 59 }).cells.LOADING).toMatchObject({
      status: "EARNED",
      amountCents: 238,
    });
  });

  it("60′ justos no es «menos de 60′»: no suma, pero no hay exceso que penalizar", () => {
    expect(day({ loadingMinutes: 60 }).cells.LOADING).toMatchObject({
      status: "NOT_MET",
      amountCents: 0,
    });
  });

  it("exceso derivado de la carga: −1,19 € por tramo de 15′ iniciado", () => {
    expect(day({ loadingMinutes: 61 }).cells.LOADING.amountCents).toBe(-119);
    expect(day({ loadingMinutes: 76 }).cells.LOADING.amountCents).toBe(-238);
  });

  it("exceso en plataforma informado explícitamente", () => {
    const cell = day({ loadingMinutes: 30, platformExcessMinutes: 20 }).cells.LOADING;
    expect(cell).toMatchObject({ status: "PENALTY", amountCents: -238 });
    expect(day({ loadingMinutes: null, platformExcessMinutes: 0 }).cells.LOADING.status).toBe(
      "EARNED",
    );
  });

  it("penalización una vez al día en lugar de por tramo", () => {
    const cfg = config((c) => (c.kpis.LOADING.platformExcessPenaltyPer = "DAY"));
    expect(day({ loadingMinutes: 120 }, cfg).cells.LOADING.amountCents).toBe(-119);
  });

  it("sin penalización configurada: solo no suma", () => {
    const cfg = config((c) => (c.kpis.LOADING.platformExcessPenaltyCents = 0));
    expect(day({ loadingMinutes: 90 }, cfg).cells.LOADING).toMatchObject({
      status: "NOT_MET",
      amountCents: 0,
    });
  });

  it("tramos completos (FLOOR)", () => {
    const cfg = config((c) => (c.blockRounding = "FLOOR"));
    expect(day({ loadingMinutes: 76 }, cfg).cells.LOADING.amountCents).toBe(-119);
  });

  it("sin datos de carga", () => {
    expect(day({ loadingMinutes: null }).cells.LOADING.status).toBe("NO_DATA");
  });

  describe("modo «Descarga en 30′»", () => {
    const cfg = config((c) => (c.kpis.LOADING.mode = "UNLOADING_30"));
    it("cumple con 30′ o menos", () => {
      expect(day({ unloadingMinutes: 30 }, cfg).cells.LOADING.amountCents).toBe(238);
    });
    it("no cumple con más de 30′, sin penalización", () => {
      expect(day({ unloadingMinutes: 31 }, cfg).cells.LOADING).toMatchObject({
        status: "NOT_MET",
        amountCents: 0,
      });
    });
    it("sin datos de descarga", () => {
      expect(day({ unloadingMinutes: null }, cfg).cells.LOADING.status).toBe("NO_DATA");
    });
  });
});

describe("fin de jornada según OptimoRoute", () => {
  const at = (h: number, m = 0) => h * 60 + m;

  it("en hora: 4,76 €", () => {
    expect(day().cells.END_OF_DAY).toMatchObject({ status: "EARNED", amountCents: 476 });
  });

  it("retraso: −1,19 € por cada 15′ iniciados", () => {
    const cell = day({ actualEndMinutes: at(18, 10) }).cells.END_OF_DAY;
    expect(cell).toMatchObject({ status: "PENALTY", amountCents: -119 });
    expect(cell.reason).toContain("10′ de retraso (plan 18:00, real 18:10)");
  });

  it("adelanto: también resta (por defecto)", () => {
    const cell = day({ actualEndMinutes: at(17, 44) }).cells.END_OF_DAY;
    expect(cell.amountCents).toBe(-238);
    expect(cell.reason).toContain("adelanto");
  });

  it("solo retraso: el adelanto cumple", () => {
    const cfg = config((c) => (c.kpis.END_OF_DAY.direction = "LATE_ONLY"));
    expect(day({ actualEndMinutes: at(17, 30) }, cfg).cells.END_OF_DAY.status).toBe("EARNED");
    expect(day({ actualEndMinutes: at(18, 1) }, cfg).cells.END_OF_DAY.amountCents).toBe(-119);
  });

  it("tolerancia configurable", () => {
    const cfg = config((c) => (c.kpis.END_OF_DAY.toleranceMinutes = 10));
    expect(day({ actualEndMinutes: at(18, 10) }, cfg).cells.END_OF_DAY.status).toBe("EARNED");
    expect(day({ actualEndMinutes: at(18, 25) }, cfg).cells.END_OF_DAY.amountCents).toBe(-119);
  });

  it("hora real pasada la medianoche", () => {
    const cell = day({ plannedEndMinutes: at(23, 30), actualEndMinutes: at(24, 30) }).cells
      .END_OF_DAY;
    expect(cell.amountCents).toBe(-4 * 119);
    expect(cell.reason).toContain("real 00:30");
  });

  it("sin penalización configurada: solo no suma", () => {
    const cfg = config((c) => (c.kpis.END_OF_DAY.penaltyPerBlockCents = 0));
    expect(day({ actualEndMinutes: at(19) }, cfg).cells.END_OF_DAY).toMatchObject({
      status: "NOT_MET",
      amountCents: 0,
    });
  });

  it("sin horas: sin datos", () => {
    expect(day({ plannedEndMinutes: null }).cells.END_OF_DAY.status).toBe("NO_DATA");
    expect(day({ actualEndMinutes: null }).cells.END_OF_DAY.status).toBe("NO_DATA");
  });
});

describe("zona", () => {
  it("Oriente y Occidente: 100 €/mes", () => {
    expect(day({ zone: "ORIENTE" }).cells.ZONE.amountCents).toBe(476);
    const cell = day({ zone: "OCCIDENTE" }).cells.ZONE;
    expect(cell.amountCents).toBe(476);
    expect(cell.reason).toContain("Occidente");
  });

  it("importes distintos por zona", () => {
    const cfg = config((c) => (c.kpis.ZONE.amountsByZone.OCCIDENTE = 8000));
    expect(day({ zone: "OCCIDENTE" }, cfg).cells.ZONE.amountCents).toBe(380);
  });

  it("sin zona: sin datos", () => {
    expect(day({ zone: null }).cells.ZONE.status).toBe("NO_DATA");
  });
});

describe("horas extra a cero", () => {
  it("sin horas extra: 4,76 €", () => {
    expect(day({ overtimeMinutes: 0 }).cells.OVERTIME.amountCents).toBe(476);
  });

  it.each([
    [1, -238],
    [15, -238],
    [16, -476],
    [31, -714],
  ])("%i′ de exceso → %i céntimos", (min, cents) => {
    expect(day({ overtimeMinutes: min }).cells.OVERTIME.amountCents).toBe(cents);
  });

  it("sin penalización configurada: solo no suma", () => {
    const cfg = config((c) => (c.kpis.OVERTIME.penaltyPerBlockCents = 0));
    expect(day({ overtimeMinutes: 20 }, cfg).cells.OVERTIME).toMatchObject({
      status: "NOT_MET",
      amountCents: 0,
    });
  });

  it("sin dato: sin datos", () => {
    expect(day({ overtimeMinutes: null }).cells.OVERTIME.status).toBe("NO_DATA");
  });
});
