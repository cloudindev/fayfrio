import { z } from "zod";
import type { KPI_KEYS, MANUAL_KPI_KEYS } from "./types";
import { ADJUSTMENT_TYPES, PALLET_SIZES, ZONES } from "./types";

/**
 * Configuración del motor. Se guarda como JSON versionado por fecha de vigencia (tabla KpiConfig)
 * y el administrador la edita desde la app. Ningún importe, tramo ni divisor vive en el código:
 * DEFAULT_KPI_CONFIG es solo el valor inicial del seed (los de la hoja de FayFrio).
 */

const cents = z.number().int().min(0).max(10_000_000);
const minutes = z
  .number()
  .int()
  .min(0)
  .max(24 * 60);
const percent = z.number().int().min(0).max(100);

const manualKpiSchema = z.object({
  enabled: z.boolean(),
  monthlyCents: cents,
  /** Penalización por cada incidencia (0 = solo pierde el importe del día). */
  penaltyPerIncidentCents: cents,
});

const deliveryTierSchema = z.object({
  min: z.number().int().min(0),
  /** null = sin tope. */
  max: z.number().int().min(0).nullable(),
  monthlyCents: cents,
});

const blockPenaltySchema = z.object({
  enabled: z.boolean(),
  monthlyCents: cents,
  penaltyPerBlockCents: cents,
  blockMinutes: z.number().int().min(1).max(240),
  toleranceMinutes: minutes,
});

export const kpiConfigSchema = z
  .object({
    /** ⚠️ PENDIENTE: divisor fijo (21) o días laborables reales del mes. */
    dayDivisorMode: z.enum(["FIXED", "WORKING_DAYS"]),
    fixedDivisor: z.number().int().min(1).max(31),
    /** Días laborables (0 = domingo … 6 = sábado) para el modo WORKING_DAYS. */
    workingWeekdays: z.array(z.number().int().min(0).max(6)).min(1),
    /** Festivos (YYYY-MM-DD) que no cuentan como laborables en el modo WORKING_DAYS. */
    holidays: z.array(z.iso.date()),
    /** "Por cada 15′": CEIL = tramos iniciados (16′ → 2 tramos), FLOOR = tramos completos. */
    blockRounding: z.enum(["CEIL", "FLOOR"]),
    /** KPI manual sin valorar: PENDING (no suma hasta que se valore) u OK (cuenta como cumplido). */
    manualMissingAs: z.enum(["PENDING", "OK"]),
    /** Si true, el total de un día nunca baja de 0. */
    dailyFloorZero: z.boolean(),
    /** Si true, el total del mes nunca baja de 0 (por defecto). */
    monthlyFloorZero: z.boolean(),

    kpis: z.object({
      TRUCK_TYPE: z.object({
        enabled: z.boolean(),
        /** Importe mensual por nº de palés del camión. */
        amountsByPallets: z.record(
          z.enum(PALLET_SIZES.map(String) as [string, ...string[]]),
          cents,
        ),
      }),
      DELIVERIES: z.object({
        enabled: z.boolean(),
        tiers: z.array(deliveryTierSchema).min(1),
        /** 0 € ese día si hay entregas pendientes sin justificar. */
        zeroIfUnjustifiedPending: z.boolean(),
      }),
      TRUCK_CARE: manualKpiSchema,
      APPS: manualKpiSchema,
      TRANSIT: z.object({
        enabled: z.boolean(),
        /** Ciudad: mismo importe que el tipo de camión. */
        cityUsesTruckAmount: z.boolean(),
        /** Importe de ciudad si cityUsesTruckAmount = false. */
        cityMonthlyCents: cents,
        industrialMonthlyCents: cents,
      }),
      LOADING: z.object({
        enabled: z.boolean(),
        /** ⚠️ PENDIENTE: KPI vigente: "Carga < 60′ + exceso en plataforma" o "Descarga en 30′". */
        mode: z.enum(["PLATFORM_EXCESS", "UNLOADING_30"]),
        monthlyCents: cents,
        /** Se cumple si la carga dura MENOS de estos minutos. */
        maxLoadingMinutes: minutes,
        /** ⚠️ PENDIENTE: −1,19 € por exceso en plataforma (por tramo o una vez al día). */
        platformExcessPenaltyCents: cents,
        platformExcessPenaltyPer: z.enum(["BLOCK", "DAY"]),
        platformExcessBlockMinutes: z.number().int().min(1).max(240),
        /** Modo UNLOADING_30: se cumple si la descarga dura como mucho estos minutos. */
        maxUnloadingMinutes: minutes,
      }),
      GOODS_INCIDENTS: manualKpiSchema,
      CUSTOMER_INCIDENTS: manualKpiSchema,
      MATERIAL_CARE: manualKpiSchema,
      PERSONAL_APPEARANCE: manualKpiSchema,
      END_OF_DAY: blockPenaltySchema.extend({
        /** ⚠️ PENDIENTE: BOTH = resta por retraso y por adelanto; LATE_ONLY = solo retraso. */
        direction: z.enum(["BOTH", "LATE_ONLY"]),
      }),
      ZONE: z.object({
        enabled: z.boolean(),
        amountsByZone: z.record(z.enum(ZONES), cents),
      }),
      OVERTIME: blockPenaltySchema,
    }),

    /** Porcentaje (0–100) que resta cada ajuste mensual. */
    adjustmentPercents: z.object({
      GOLPE: percent,
      ROTURA: percent,
      REITERACION: percent,
      /** Tope de la infracción leve: el admin elige el % hasta este valor. */
      INFRACCION_LEVE_MAX: percent,
      INFRACCION_GRAVE: percent,
      SUSPENSION: percent,
      REGISTRO_ERRONEO: percent,
      MATERIAL_PENDIENTE: percent,
    }),
    reiteration: z.object({
      /** Detectar la reiteración automáticamente mirando el historial. */
      auto: z.boolean(),
      types: z.array(z.enum(ADJUSTMENT_TYPES)).min(1),
      /** "2 en menos de N meses". */
      windowMonths: z.number().int().min(1).max(24),
    }),
    /** Duración (meses, incluido el de inicio) de las sanciones que se extienden. */
    sanctionMonths: z.object({
      SUSPENSION: z.number().int().min(1).max(24),
      REGISTRO_ERRONEO: z.number().int().min(1).max(24),
    }),
  })
  .superRefine((cfg, ctx) => {
    // Los tramos de entregas deben estar ordenados, sin huecos ni solapes, empezar en 0 y acabar sin tope.
    const tiers = cfg.kpis.DELIVERIES.tiers;
    tiers.forEach((tier, i) => {
      const path = ["kpis", "DELIVERIES", "tiers", i];
      if (i === 0 && tier.min !== 0) {
        ctx.addIssue({
          code: "custom",
          path,
          message: "El primer tramo debe empezar en 0 entregas",
        });
      }
      if (tier.max !== null && tier.max < tier.min) {
        ctx.addIssue({
          code: "custom",
          path,
          message: "El máximo del tramo es menor que el mínimo",
        });
      }
      const next = tiers[i + 1];
      if (next) {
        if (tier.max === null || next.min !== tier.max + 1) {
          ctx.addIssue({
            code: "custom",
            path,
            message: `El tramo ${i + 2} debe empezar justo después del tramo ${i + 1}`,
          });
        }
      } else if (tier.max !== null) {
        ctx.addIssue({ code: "custom", path, message: "El último tramo no debe tener máximo" });
      }
    });
  });

export type KpiConfig = z.infer<typeof kpiConfigSchema>;

/** Valores de la hoja de FayFrio. Solo para el seed y los tests: en la app se leen de la BD. */
export const DEFAULT_KPI_CONFIG: KpiConfig = {
  dayDivisorMode: "FIXED",
  fixedDivisor: 21,
  workingWeekdays: [1, 2, 3, 4, 5],
  holidays: [],
  blockRounding: "CEIL",
  manualMissingAs: "PENDING",
  dailyFloorZero: false,
  monthlyFloorZero: true,
  kpis: {
    TRUCK_TYPE: {
      enabled: true,
      amountsByPallets: { "8": 3000, "10": 4000, "15": 6000, "18": 8000, "19": 10000 },
    },
    DELIVERIES: {
      enabled: true,
      // ⚠️ PENDIENTE: la hoja dice ">26"; el 26 queda sin tramo → lo incluimos en el último.
      tiers: [
        { min: 0, max: 9, monthlyCents: 3000 },
        { min: 10, max: 15, monthlyCents: 5000 },
        { min: 16, max: 20, monthlyCents: 6000 },
        { min: 21, max: 25, monthlyCents: 7500 },
        { min: 26, max: null, monthlyCents: 10000 },
      ],
      zeroIfUnjustifiedPending: true,
    },
    TRUCK_CARE: { enabled: true, monthlyCents: 5000, penaltyPerIncidentCents: 0 },
    APPS: { enabled: true, monthlyCents: 3000, penaltyPerIncidentCents: 3000 },
    TRANSIT: {
      enabled: true,
      cityUsesTruckAmount: true,
      cityMonthlyCents: 0,
      industrialMonthlyCents: 3000,
    },
    LOADING: {
      enabled: true,
      mode: "PLATFORM_EXCESS",
      monthlyCents: 5000,
      maxLoadingMinutes: 60,
      platformExcessPenaltyCents: 119,
      platformExcessPenaltyPer: "BLOCK",
      platformExcessBlockMinutes: 15,
      maxUnloadingMinutes: 30,
    },
    GOODS_INCIDENTS: { enabled: true, monthlyCents: 3000, penaltyPerIncidentCents: 3000 },
    CUSTOMER_INCIDENTS: { enabled: true, monthlyCents: 3000, penaltyPerIncidentCents: 3000 },
    MATERIAL_CARE: { enabled: true, monthlyCents: 3000, penaltyPerIncidentCents: 3000 },
    PERSONAL_APPEARANCE: { enabled: true, monthlyCents: 3000, penaltyPerIncidentCents: 3000 },
    END_OF_DAY: {
      enabled: true,
      monthlyCents: 10000,
      penaltyPerBlockCents: 119,
      blockMinutes: 15,
      toleranceMinutes: 0,
      direction: "BOTH",
    },
    ZONE: { enabled: true, amountsByZone: { ORIENTE: 10000, OCCIDENTE: 10000 } },
    OVERTIME: {
      enabled: true,
      monthlyCents: 10000,
      penaltyPerBlockCents: 238,
      blockMinutes: 15,
      toleranceMinutes: 0,
    },
  },
  adjustmentPercents: {
    GOLPE: 25,
    ROTURA: 25,
    REITERACION: 50,
    INFRACCION_LEVE_MAX: 50,
    INFRACCION_GRAVE: 100,
    SUSPENSION: 100,
    REGISTRO_ERRONEO: 100,
    MATERIAL_PENDIENTE: 100,
  },
  reiteration: { auto: true, types: ["GOLPE", "ROTURA"], windowMonths: 3 },
  sanctionMonths: { SUSPENSION: 3, REGISTRO_ERRONEO: 3 },
};

/** Valida y devuelve la configuración (lanza ZodError si no es válida). */
export function parseKpiConfig(raw: unknown): KpiConfig {
  return kpiConfigSchema.parse(raw);
}

/** Etiquetas es-ES de cada KPI (cabeceras de la hoja). */
export const KPI_LABELS: Record<(typeof KPI_KEYS)[number], string> = {
  TRUCK_TYPE: "Tipo de camión",
  DELIVERIES: "Nº de entregas",
  TRUCK_CARE: "Cuidado del camión",
  APPS: "Gestión de apps",
  TRANSIT: "Tránsito ciudad / polígono",
  LOADING: "Carga en menos de 60′",
  GOODS_INCIDENTS: "Incidencias mercancía",
  CUSTOMER_INCIDENTS: "Incidencias clientes",
  MATERIAL_CARE: "Cuidado del material",
  PERSONAL_APPEARANCE: "Aspecto personal",
  END_OF_DAY: "Fin de jornada OptimoRoute",
  ZONE: "Zona",
  OVERTIME: "Horas extra a cero",
};

export const MANUAL_KPI_LABELS: Record<(typeof MANUAL_KPI_KEYS)[number], string> = {
  TRUCK_CARE: KPI_LABELS.TRUCK_CARE,
  APPS: KPI_LABELS.APPS,
  GOODS_INCIDENTS: KPI_LABELS.GOODS_INCIDENTS,
  CUSTOMER_INCIDENTS: KPI_LABELS.CUSTOMER_INCIDENTS,
  MATERIAL_CARE: KPI_LABELS.MATERIAL_CARE,
  PERSONAL_APPEARANCE: KPI_LABELS.PERSONAL_APPEARANCE,
};

export const ADJUSTMENT_LABELS: Record<(typeof ADJUSTMENT_TYPES)[number], string> = {
  GOLPE: "Golpe",
  ROTURA: "Rotura",
  REITERACION: "Reiteración",
  INFRACCION_LEVE: "Infracción leve",
  INFRACCION_GRAVE: "Infracción grave",
  SUSPENSION: "Suspensión de empleo y sueldo",
  REGISTRO_ERRONEO: "Registro erróneo reiterado",
  MATERIAL_PENDIENTE: "Material corporativo pendiente de abonar",
};
