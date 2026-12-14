import { z } from "zod";
import { MANUAL_KPI_KEYS, TRANSIT_TYPES, ZONES } from "@/lib/kpi-engine/types";

/** Campos que rellena la sincronización (OptimoRoute / Sesame). */
export const AUTO_FIELDS = [
  "worked",
  "truckId",
  "deliveries",
  "pendingDeliveries",
  "justifiedPendingDeliveries",
  "transitType",
  "zone",
  "loadingMinutes",
  "platformExcessMinutes",
  "unloadingMinutes",
  "plannedEndMinutes",
  "actualEndMinutes",
  "overtimeMinutes",
] as const;
export type AutoField = (typeof AUTO_FIELDS)[number];

export const AUTO_FIELD_LABELS: Record<AutoField, string> = {
  worked: "Día trabajado",
  truckId: "Camión",
  deliveries: "Nº de entregas",
  pendingDeliveries: "Entregas pendientes",
  justifiedPendingDeliveries: "Pendientes justificadas",
  transitType: "Tránsito",
  zone: "Zona",
  loadingMinutes: "Minutos de carga",
  platformExcessMinutes: "Exceso en plataforma (min)",
  unloadingMinutes: "Minutos de descarga",
  plannedEndMinutes: "Fin planificado",
  actualEndMinutes: "Fin real",
  overtimeMinutes: "Horas extra (min)",
};

/** Claves que genera la app para las fotos: incidencias/YYYY-MM/<id>.<ext> (sin "..", sin rutas libres). */
export const PHOTO_KEY_RE = /^incidencias\/\d{4}-\d{2}\/[a-z0-9]{16,40}\.(jpg|png|webp)$/;

const count = z.number().int("Debe ser un número entero").min(0, "No puede ser negativo").max(500);
const minutes = z
  .number()
  .int("Debe ser un número entero")
  .min(0, "No puede ser negativo")
  .max(24 * 60);
/** Hasta 48 h: el fin real puede pasar de la medianoche. */
const clock = z
  .number()
  .int()
  .min(0)
  .max(48 * 60 - 1);

export const manualEntrySchema = z.object({
  kpi: z.enum(MANUAL_KPI_KEYS),
  status: z.enum(["OK", "INCIDENT"]),
  incidents: z.number().int().min(0).max(50),
  note: z.string().trim().max(1000).nullable(),
  photoKey: z.string().regex(PHOTO_KEY_RE, "Foto inválida").nullable(),
});
export type ManualEntryInput = z.infer<typeof manualEntrySchema>;

export const dailyReportSchema = z
  .object({
    driverId: z.string().min(1),
    date: z.iso.date(),
    worked: z.boolean(),
    truckId: z.string().min(1).nullable(),
    deliveries: count.nullable(),
    pendingDeliveries: count.nullable(),
    justifiedPendingDeliveries: count.nullable(),
    transitType: z.enum(TRANSIT_TYPES).nullable(),
    zone: z.enum(ZONES).nullable(),
    loadingMinutes: minutes.nullable(),
    platformExcessMinutes: minutes.nullable(),
    unloadingMinutes: minutes.nullable(),
    plannedEndMinutes: clock.nullable(),
    actualEndMinutes: clock.nullable(),
    overtimeMinutes: minutes.nullable(),
    notes: z.string().trim().max(2000).nullable(),
    /** Motivo de la corrección de datos automáticos. */
    reason: z.string().trim().max(500).nullable(),
    /** KPIs valorados. Los que no aparecen quedan "pendientes de valorar". */
    manual: z.array(manualEntrySchema).max(MANUAL_KPI_KEYS.length),
  })
  .superRefine((v, ctx) => {
    if ((v.justifiedPendingDeliveries ?? 0) > (v.pendingDeliveries ?? 0)) {
      ctx.addIssue({
        code: "custom",
        path: ["justifiedPendingDeliveries"],
        message: "No puede haber más justificadas que pendientes",
      });
    }
    if ((v.pendingDeliveries ?? 0) > (v.deliveries ?? 0) && v.deliveries !== null) {
      ctx.addIssue({
        code: "custom",
        path: ["pendingDeliveries"],
        message: "No puede haber más pendientes que entregas",
      });
    }
    const kpis = v.manual.map((m) => m.kpi);
    if (new Set(kpis).size !== kpis.length) {
      ctx.addIssue({ code: "custom", path: ["manual"], message: "KPI repetido" });
    }
    v.manual.forEach((m, i) => {
      if (m.status === "INCIDENT" && m.incidents < 1) {
        ctx.addIssue({
          code: "custom",
          path: ["manual", i, "incidents"],
          message: "Indica al menos 1 incidencia",
        });
      }
    });
  });
export type DailyReportInput = z.infer<typeof dailyReportSchema>;
