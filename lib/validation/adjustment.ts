import { z } from "zod";
import { ADJUSTMENT_TYPES } from "@/lib/kpi-engine/types";

/** REITERACION se detecta sola; el admin puede añadirla a mano si hace falta. */
export const adjustmentSchema = z
  .object({
    driverId: z.string().min(1),
    type: z.enum(ADJUSTMENT_TYPES),
    date: z.iso.date({ error: "Fecha obligatoria" }),
    percent: z.number().int().min(0).max(100).nullable(),
    note: z.string().trim().max(500).nullable(),
  })
  .superRefine((v, ctx) => {
    if (v.type === "INFRACCION_LEVE" && v.percent === null) {
      ctx.addIssue({
        code: "custom",
        path: ["percent"],
        message: "Indica el porcentaje de la infracción leve",
      });
    }
  });
export type AdjustmentFormInput = z.infer<typeof adjustmentSchema>;
