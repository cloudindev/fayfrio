/** Tipos del motor de cálculo. Todo importe es un entero en céntimos. */

export type Cents = number;
/** Fecha ISO "YYYY-MM-DD" (fecha local de Madrid, sin hora). */
export type IsoDate = string;
/** Mes "YYYY-MM". */
export type YearMonth = string;

export const KPI_KEYS = [
  "TRUCK_TYPE",
  "DELIVERIES",
  "TRUCK_CARE",
  "APPS",
  "TRANSIT",
  "LOADING",
  "GOODS_INCIDENTS",
  "CUSTOMER_INCIDENTS",
  "MATERIAL_CARE",
  "PERSONAL_APPEARANCE",
  "END_OF_DAY",
  "ZONE",
  "OVERTIME",
] as const;
export type KpiKey = (typeof KPI_KEYS)[number];

/** KPIs que valora a mano el jefe de tráfico. */
export const MANUAL_KPI_KEYS = [
  "TRUCK_CARE",
  "APPS",
  "GOODS_INCIDENTS",
  "CUSTOMER_INCIDENTS",
  "MATERIAL_CARE",
  "PERSONAL_APPEARANCE",
] as const;
export type ManualKpiKey = (typeof MANUAL_KPI_KEYS)[number];

export const PALLET_SIZES = [8, 10, 15, 18, 19] as const;
export type PalletSize = (typeof PALLET_SIZES)[number];

export const TRANSIT_TYPES = ["CITY", "INDUSTRIAL"] as const;
export type TransitType = (typeof TRANSIT_TYPES)[number];

export const ZONES = ["ORIENTE", "OCCIDENTE"] as const;
export type Zone = (typeof ZONES)[number];

export const ADJUSTMENT_TYPES = [
  "GOLPE",
  "ROTURA",
  "REITERACION",
  "INFRACCION_LEVE",
  "INFRACCION_GRAVE",
  "SUSPENSION",
  "REGISTRO_ERRONEO",
  "MATERIAL_PENDIENTE",
] as const;
export type AdjustmentType = (typeof ADJUSTMENT_TYPES)[number];

export type ManualStatus = "OK" | "INCIDENT";

export interface ManualKpiValue {
  status: ManualStatus;
  /** Nº de incidencias (solo cuenta si status = INCIDENT; mínimo 1). */
  incidents: number;
}

/** Datos de un día de un chofer (un parte diario). */
export interface DayInput {
  date: IsoDate;
  /** false = día no trabajado (vacaciones, baja, descanso): no suma ni resta. */
  worked: boolean;
  truckPallets: number | null;
  deliveries: number | null;
  pendingDeliveries: number | null;
  justifiedPendingDeliveries: number | null;
  transitType: TransitType | null;
  zone: Zone | null;
  loadingMinutes: number | null;
  platformExcessMinutes: number | null;
  unloadingMinutes: number | null;
  /** Hora de fin planificada (OptimoRoute), en minutos desde las 00:00. */
  plannedEndMinutes: number | null;
  /** Hora de fin real (Sesame), en minutos desde las 00:00. */
  actualEndMinutes: number | null;
  overtimeMinutes: number | null;
  manual: Partial<Record<ManualKpiKey, ManualKpiValue>>;
}

export type CellStatus =
  /** Cumple: suma el importe diario. */
  | "EARNED"
  /** No cumple, sin penalización. */
  | "NOT_MET"
  /** No cumple y resta una penalización. */
  | "PENALTY"
  /** Faltan datos para evaluar. */
  | "NO_DATA"
  /** KPI manual sin valorar todavía. */
  | "PENDING"
  /** KPI desactivado en la configuración (o día no trabajado). */
  | "DISABLED";

export interface Cell {
  kpi: KpiKey;
  amountCents: Cents;
  status: CellStatus;
  /** Motivo legible (es-ES) para el tooltip de la hoja. */
  reason: string;
}

export interface DayBreakdown {
  date: IsoDate;
  worked: boolean;
  cells: Record<KpiKey, Cell>;
  earnedCents: Cents;
  penaltyCents: Cents;
  /** Suma del día (con suelo en 0 si dailyFloorZero). */
  totalCents: Cents;
}

export interface AdjustmentInput {
  id?: string;
  type: AdjustmentType;
  /** Solo se usa en INFRACCION_LEVE (el admin elige, con tope en la config). */
  percent?: number;
  date: IsoDate;
  note?: string;
}

export interface AppliedAdjustment {
  id?: string;
  type: AdjustmentType;
  percent: number;
  beforeCents: Cents;
  afterCents: Cents;
  /** true si lo ha detectado el motor (p. ej. reiteración). */
  auto: boolean;
  reason: string;
}

export interface MonthInput {
  month: YearMonth;
  days: DayInput[];
  /** Ajustes del mes (incluidos los generados por sanciones de varios meses). */
  adjustments: AdjustmentInput[];
  /** Ajustes de meses anteriores (para detectar reiteraciones). */
  history: AdjustmentInput[];
}

export interface MonthBreakdown {
  month: YearMonth;
  divisor: number;
  /** Importe diario de cada KPI de importe fijo (para la cabecera de la hoja). */
  days: DayBreakdown[];
  workedDays: number;
  kpiTotals: Record<KpiKey, Cents>;
  earnedCents: Cents;
  penaltyCents: Cents;
  /** Suma de los días. */
  subtotalCents: Cents;
  /** Subtotal tras aplicar el suelo mensual (si está activo). */
  baseCents: Cents;
  adjustments: AppliedAdjustment[];
  totalCents: Cents;
  warnings: string[];
}
