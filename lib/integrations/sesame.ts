import { z } from "zod";
import { chunk, defaultDeps, type HttpDeps, requestJson } from "@/lib/integrations/http";
import type { SesameClient, SesameEmployee, SesameEmployeeDay } from "@/lib/integrations/types";

export const DEFAULT_SESAME_BASE_URL = "https://api-eu1.sesametime.com";

const metaSchema = z
  .looseObject({ currentPage: z.number().nullish(), lastPage: z.number().nullish() })
  .nullish();
const page = <T extends z.ZodType>(item: T) =>
  z.looseObject({ data: z.array(item).default([]), meta: metaSchema });

export const employeeSchema = z.looseObject({
  id: z.string(),
  firstName: z.string().nullish(),
  lastName: z.string().nullish(),
  email: z.string().nullish(),
  code: z.union([z.string(), z.number()]).nullish(),
});
export const workedHoursSchema = z.looseObject({
  employeeId: z.string(),
  secondsWorked: z.number().nullish(),
  secondsToWork: z.number().nullish(),
});

const MAX_PAGES = 50;

export function createSesameClient(
  token: string,
  baseUrl = DEFAULT_SESAME_BASE_URL,
  deps: HttpDeps = defaultDeps,
): SesameClient {
  const base = baseUrl.replace(/\/+$/, "");
  const get = (path: string, params: Record<string, string>, label: string) =>
    requestJson(
      `${base}${path}?${new URLSearchParams(params)}`,
      { headers: { Authorization: `Bearer ${token}` }, label },
      deps,
    );

  async function all<T extends z.ZodType>(
    path: string,
    params: Record<string, string>,
    item: T,
    label: string,
  ): Promise<Array<z.infer<T>>> {
    const out: Array<z.infer<T>> = [];
    for (let p = 1; p <= MAX_PAGES; p++) {
      const res = page(item).parse(
        await get(path, { ...params, page: String(p), limit: "100" }, label),
      );
      out.push(...res.data);
      const last = res.meta?.lastPage ?? 1;
      if (p >= last || res.data.length === 0) break;
    }
    return out;
  }

  return {
    async ping() {
      await get("/core/v3/info", {}, "Sesame info");
    },
    async listEmployees(): Promise<SesameEmployee[]> {
      const rows = await all("/core/v3/employees", {}, employeeSchema, "Sesame employees");
      return rows.map((e) => ({
        id: e.id,
        name: [e.firstName, e.lastName].filter(Boolean).join(" ") || e.id,
        email: e.email ?? null,
        code: e.code === null || e.code === undefined ? null : String(e.code),
      }));
    },
    async getWorkedHours(date, employeeIds): Promise<SesameEmployeeDay[]> {
      const out: SesameEmployeeDay[] = [];
      for (const ids of chunk(employeeIds, 50)) {
        const rows = await all(
          "/schedule/v1/reports/worked-hours",
          { "employeeIds[in]": ids.join(","), from: date, to: date },
          workedHoursSchema,
          "Sesame worked-hours",
        );
        out.push(
          ...rows.map((r) => ({
            employeeId: r.employeeId,
            secondsWorked: r.secondsWorked ?? 0,
            secondsToWork: r.secondsToWork ?? 0,
          })),
        );
      }
      return out;
    },
  };
}

/** Horas extra del día en minutos: lo trabajado por encima de lo previsto. */
export function overtimeMinutes(day: SesameEmployeeDay): number {
  return Math.max(0, Math.floor((day.secondsWorked - day.secondsToWork) / 60));
}
