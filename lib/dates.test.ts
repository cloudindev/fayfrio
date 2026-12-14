import { describe, expect, it } from "vitest";
import {
  dayLabel,
  dbDateToIso,
  hhmmToMinutes,
  hourInMadrid,
  isValidMonth,
  isoToDbDate,
  minutesToHhmm,
  monthLabel,
  monthRange,
  nextDay,
  previousDay,
  todayInMadrid,
  weekdayShort,
} from "@/lib/dates";

describe("fechas en Madrid", () => {
  it("hoy y la hora en Madrid (cambio de día en UTC+1)", () => {
    expect(todayInMadrid(new Date("2026-12-14T23:30:00Z"))).toBe("2026-12-15");
    expect(hourInMadrid(new Date("2026-12-14T01:00:00Z"))).toBe(2);
    expect(hourInMadrid(new Date("2026-07-14T00:00:00Z"))).toBe(2); // verano: UTC+2
  });

  it("convierte entre ISO y DATE de BD", () => {
    const d = isoToDbDate("2026-12-14");
    expect(d.toISOString()).toBe("2026-12-14T00:00:00.000Z");
    expect(dbDateToIso(d)).toBe("2026-12-14");
    expect(() => isoToDbDate("2026-02-30")).toThrow(RangeError);
  });

  it("días anterior y siguiente", () => {
    expect(previousDay("2027-01-01")).toBe("2026-12-31");
    expect(nextDay("2028-02-28")).toBe("2028-02-29");
  });

  it("rango de un mes", () => {
    const r = monthRange("2026-12");
    expect(dbDateToIso(r.gte)).toBe("2026-12-01");
    expect(dbDateToIso(r.lt)).toBe("2027-01-01");
    expect(isValidMonth("2026-12")).toBe(true);
    expect(isValidMonth("2026-1")).toBe(false);
  });

  it("horas HH:MM", () => {
    expect(hhmmToMinutes("18:05")).toBe(1085);
    expect(hhmmToMinutes("24:00")).toBeNull();
    expect(hhmmToMinutes("")).toBeNull();
    expect(minutesToHhmm(1085)).toBe("18:05");
    expect(minutesToHhmm(1470)).toBe("00:30");
    expect(minutesToHhmm(null)).toBe("");
  });

  it("etiquetas en español", () => {
    expect(monthLabel("2026-12")).toBe("diciembre de 2026");
    expect(dayLabel("2026-12-14")).toBe("lunes, 14 de diciembre");
    expect(weekdayShort("2026-12-14")).toBe("lu");
  });
});
