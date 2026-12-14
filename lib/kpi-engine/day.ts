import { type KpiConfig, KPI_LABELS } from "./config";
import { countBlocks, dailyAmount } from "./money";
import {
  type Cell,
  type DayBreakdown,
  type DayInput,
  type KpiKey,
  KPI_KEYS,
  type ManualKpiKey,
  MANUAL_KPI_KEYS,
} from "./types";

/** "1,42 €" (formato fijo para los motivos; el motor no depende de Intl). */
export function eur(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")} €`;
}

const isManual = (kpi: KpiKey): kpi is ManualKpiKey =>
  (MANUAL_KPI_KEYS as readonly string[]).includes(kpi);

function cell(kpi: KpiKey, amountCents: number, status: Cell["status"], reason: string): Cell {
  // Normaliza -0 (p. ej. penalización configurada a 0) a 0.
  return { kpi, amountCents: amountCents === 0 ? 0 : amountCents, status, reason };
}

const earned = (kpi: KpiKey, amount: number, reason: string) => cell(kpi, amount, "EARNED", reason);
const noData = (kpi: KpiKey, reason: string) => cell(kpi, 0, "NO_DATA", reason);

function hhmm(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

function truckTypeMonthly(day: DayInput, config: KpiConfig): number | null {
  if (day.truckPallets === null) return null;
  return config.kpis.TRUCK_TYPE.amountsByPallets[String(day.truckPallets)] ?? null;
}

function evalTruckType(day: DayInput, config: KpiConfig, divisor: number): Cell {
  if (day.truckPallets === null) return noData("TRUCK_TYPE", "Sin camión asignado");
  const monthly = truckTypeMonthly(day, config);
  if (monthly === null) {
    return noData(
      "TRUCK_TYPE",
      `No hay importe configurado para camiones de ${day.truckPallets} palés`,
    );
  }
  const amount = dailyAmount(monthly, divisor);
  return earned(
    "TRUCK_TYPE",
    amount,
    `Camión de ${day.truckPallets} palés: ${eur(monthly)}/mes ÷ ${divisor} = ${eur(amount)}`,
  );
}

function evalDeliveries(day: DayInput, config: KpiConfig, divisor: number): Cell {
  const cfg = config.kpis.DELIVERIES;
  if (day.deliveries === null) return noData("DELIVERIES", "Sin nº de entregas");
  const unjustified = Math.max(
    0,
    (day.pendingDeliveries ?? 0) - (day.justifiedPendingDeliveries ?? 0),
  );
  if (cfg.zeroIfUnjustifiedPending && unjustified > 0) {
    return cell(
      "DELIVERIES",
      0,
      "NOT_MET",
      `${unjustified} entrega(s) pendiente(s) sin justificar: 0 € ese día`,
    );
  }
  const n = day.deliveries;
  // La configuración garantiza tramos contiguos desde 0 y el último sin tope: siempre hay tramo.
  const tier = cfg.tiers.find((t) => n >= t.min && (t.max === null || n <= t.max))!;
  const amount = dailyAmount(tier.monthlyCents, divisor);
  const range = tier.max === null ? `≥ ${tier.min}` : `${tier.min}–${tier.max}`;
  return earned(
    "DELIVERIES",
    amount,
    `${n} entregas (tramo ${range}): ${eur(tier.monthlyCents)}/mes ÷ ${divisor} = ${eur(amount)}`,
  );
}

function evalManual(kpi: ManualKpiKey, day: DayInput, config: KpiConfig, divisor: number): Cell {
  const cfg = config.kpis[kpi];
  const amount = dailyAmount(cfg.monthlyCents, divisor);
  const value = day.manual[kpi];
  if (!value) {
    if (config.manualMissingAs === "OK") {
      return earned(kpi, amount, `Sin valorar (cuenta como OK): ${eur(amount)}`);
    }
    return cell(kpi, 0, "PENDING", "Pendiente de valorar por el jefe de tráfico");
  }
  if (value.status === "OK") return earned(kpi, amount, `OK: ${eur(amount)}`);
  const incidents = Math.max(1, value.incidents);
  const penalty = incidents * cfg.penaltyPerIncidentCents;
  if (penalty === 0) {
    return cell(kpi, 0, "NOT_MET", `${incidents} incidencia(s): no suma ese día`);
  }
  return cell(
    kpi,
    -penalty,
    "PENALTY",
    `${incidents} incidencia(s) × ${eur(cfg.penaltyPerIncidentCents)} = ${eur(-penalty)}`,
  );
}

function evalTransit(day: DayInput, config: KpiConfig, divisor: number): Cell {
  const cfg = config.kpis.TRANSIT;
  if (day.transitType === null) return noData("TRANSIT", "Sin tipo de tránsito");
  if (day.transitType === "INDUSTRIAL") {
    const amount = dailyAmount(cfg.industrialMonthlyCents, divisor);
    return earned(
      "TRANSIT",
      amount,
      `Polígono: ${eur(cfg.industrialMonthlyCents)}/mes ÷ ${divisor} = ${eur(amount)}`,
    );
  }
  if (!cfg.cityUsesTruckAmount) {
    const amount = dailyAmount(cfg.cityMonthlyCents, divisor);
    return earned(
      "TRANSIT",
      amount,
      `Ciudad: ${eur(cfg.cityMonthlyCents)}/mes ÷ ${divisor} = ${eur(amount)}`,
    );
  }
  const monthly = truckTypeMonthly(day, config);
  if (monthly === null) {
    return noData(
      "TRANSIT",
      "Ciudad: el importe depende del camión y no hay camión válido asignado",
    );
  }
  const amount = dailyAmount(monthly, divisor);
  return earned(
    "TRANSIT",
    amount,
    `Ciudad (camión de ${day.truckPallets} palés): ${eur(monthly)}/mes ÷ ${divisor} = ${eur(amount)}`,
  );
}

function evalLoading(day: DayInput, config: KpiConfig, divisor: number): Cell {
  const cfg = config.kpis.LOADING;
  const amount = dailyAmount(cfg.monthlyCents, divisor);

  if (cfg.mode === "UNLOADING_30") {
    if (day.unloadingMinutes === null) return noData("LOADING", "Sin minutos de descarga");
    if (day.unloadingMinutes <= cfg.maxUnloadingMinutes) {
      return earned(
        "LOADING",
        amount,
        `Descarga en ${day.unloadingMinutes}′ (≤ ${cfg.maxUnloadingMinutes}′): ${eur(amount)}`,
      );
    }
    return cell(
      "LOADING",
      0,
      "NOT_MET",
      `Descarga en ${day.unloadingMinutes}′ (> ${cfg.maxUnloadingMinutes}′)`,
    );
  }

  if (day.loadingMinutes === null && day.platformExcessMinutes === null) {
    return noData("LOADING", "Sin minutos de carga");
  }
  const excess =
    day.platformExcessMinutes ?? Math.max(0, (day.loadingMinutes ?? 0) - cfg.maxLoadingMinutes);
  const loadingOk = day.loadingMinutes === null || day.loadingMinutes < cfg.maxLoadingMinutes;
  if (loadingOk && excess === 0) {
    const detail =
      day.loadingMinutes === null ? "sin exceso en plataforma" : `carga en ${day.loadingMinutes}′`;
    return earned("LOADING", amount, `Cumple (${detail}): ${eur(amount)}`);
  }
  if (excess === 0) {
    return cell(
      "LOADING",
      0,
      "NOT_MET",
      `Carga en ${day.loadingMinutes}′ (no es menos de ${cfg.maxLoadingMinutes}′)`,
    );
  }
  const units =
    cfg.platformExcessPenaltyPer === "DAY"
      ? 1
      : countBlocks(excess, cfg.platformExcessBlockMinutes, 0, config.blockRounding);
  const penalty = units * cfg.platformExcessPenaltyCents;
  const how =
    cfg.platformExcessPenaltyPer === "DAY"
      ? eur(-penalty)
      : `${units} tramo(s) de ${cfg.platformExcessBlockMinutes}′ × ${eur(cfg.platformExcessPenaltyCents)} = ${eur(-penalty)}`;
  return cell(
    "LOADING",
    -penalty,
    penalty === 0 ? "NOT_MET" : "PENALTY",
    `Exceso en plataforma de ${excess}′: ${how}`,
  );
}

function evalEndOfDay(day: DayInput, config: KpiConfig, divisor: number): Cell {
  const cfg = config.kpis.END_OF_DAY;
  if (day.plannedEndMinutes === null || day.actualEndMinutes === null) {
    return noData("END_OF_DAY", "Falta la hora de fin planificada o la real");
  }
  const diff = day.actualEndMinutes - day.plannedEndMinutes;
  const deviation = cfg.direction === "LATE_ONLY" ? Math.max(0, diff) : Math.abs(diff);
  const blocks = countBlocks(
    deviation,
    cfg.blockMinutes,
    cfg.toleranceMinutes,
    config.blockRounding,
  );
  const times = `plan ${hhmm(day.plannedEndMinutes)}, real ${hhmm(day.actualEndMinutes)}`;
  if (blocks === 0) {
    const amount = dailyAmount(cfg.monthlyCents, divisor);
    return earned("END_OF_DAY", amount, `Fin de jornada en hora (${times}): ${eur(amount)}`);
  }
  const penalty = blocks * cfg.penaltyPerBlockCents;
  const kind = diff > 0 ? "retraso" : "adelanto";
  return cell(
    "END_OF_DAY",
    -penalty,
    penalty === 0 ? "NOT_MET" : "PENALTY",
    `${Math.abs(diff)}′ de ${kind} (${times}): ${blocks} tramo(s) × ${eur(cfg.penaltyPerBlockCents)} = ${eur(-penalty)}`,
  );
}

function evalZone(day: DayInput, config: KpiConfig, divisor: number): Cell {
  if (day.zone === null) return noData("ZONE", "Sin zona");
  const monthly = config.kpis.ZONE.amountsByZone[day.zone];
  const amount = dailyAmount(monthly, divisor);
  const label = day.zone === "ORIENTE" ? "Oriente" : "Occidente";
  return earned("ZONE", amount, `${label}: ${eur(monthly)}/mes ÷ ${divisor} = ${eur(amount)}`);
}

function evalOvertime(day: DayInput, config: KpiConfig, divisor: number): Cell {
  const cfg = config.kpis.OVERTIME;
  if (day.overtimeMinutes === null) return noData("OVERTIME", "Sin dato de horas extra");
  const blocks = countBlocks(
    day.overtimeMinutes,
    cfg.blockMinutes,
    cfg.toleranceMinutes,
    config.blockRounding,
  );
  if (blocks === 0) {
    const amount = dailyAmount(cfg.monthlyCents, divisor);
    return earned(
      "OVERTIME",
      amount,
      `Horas extra a cero (${day.overtimeMinutes}′): ${eur(amount)}`,
    );
  }
  const penalty = blocks * cfg.penaltyPerBlockCents;
  return cell(
    "OVERTIME",
    -penalty,
    penalty === 0 ? "NOT_MET" : "PENALTY",
    `${day.overtimeMinutes}′ de horas extra: ${blocks} tramo(s) × ${eur(cfg.penaltyPerBlockCents)} = ${eur(-penalty)}`,
  );
}

function evaluate(kpi: KpiKey, day: DayInput, config: KpiConfig, divisor: number): Cell {
  if (!config.kpis[kpi].enabled)
    return cell(kpi, 0, "DISABLED", `${KPI_LABELS[kpi]}: KPI desactivado`);
  if (isManual(kpi)) return evalManual(kpi, day, config, divisor);
  switch (kpi) {
    case "TRUCK_TYPE":
      return evalTruckType(day, config, divisor);
    case "DELIVERIES":
      return evalDeliveries(day, config, divisor);
    case "TRANSIT":
      return evalTransit(day, config, divisor);
    case "LOADING":
      return evalLoading(day, config, divisor);
    case "END_OF_DAY":
      return evalEndOfDay(day, config, divisor);
    case "ZONE":
      return evalZone(day, config, divisor);
    case "OVERTIME":
      return evalOvertime(day, config, divisor);
  }
}

/** Calcula un día. Es lo que usa la vista previa del parte diario. */
export function computeDay(day: DayInput, config: KpiConfig, divisor: number): DayBreakdown {
  const cells = {} as Record<KpiKey, Cell>;
  if (!day.worked) {
    for (const kpi of KPI_KEYS) cells[kpi] = cell(kpi, 0, "DISABLED", "Día no trabajado");
    return { date: day.date, worked: false, cells, earnedCents: 0, penaltyCents: 0, totalCents: 0 };
  }
  let earnedCents = 0;
  let penaltyCents = 0;
  for (const kpi of KPI_KEYS) {
    const c = evaluate(kpi, day, config, divisor);
    cells[kpi] = c;
    if (c.amountCents > 0) earnedCents += c.amountCents;
    else penaltyCents -= c.amountCents;
  }
  const raw = earnedCents - penaltyCents;
  const totalCents = config.dailyFloorZero ? Math.max(0, raw) : raw;
  return { date: day.date, worked: true, cells, earnedCents, penaltyCents, totalCents };
}
