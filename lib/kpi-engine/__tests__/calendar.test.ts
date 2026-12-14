import { describe, expect, it } from "vitest";
import {
  addMonths,
  addMonthsToDate,
  dayDivisor,
  daysInMonth,
  isValidIsoDate,
  monthDates,
  monthOf,
  parseYearMonth,
  weekday,
  workingDaysInMonth,
} from "../calendar";
import { config } from "./helpers";

describe("calendario", () => {
  it("valida meses y fechas", () => {
    expect(parseYearMonth("2026-12")).toEqual({ year: 2026, month: 12 });
    expect(() => parseYearMonth("2026-13")).toThrow(RangeError);
    expect(() => parseYearMonth("26-1")).toThrow(RangeError);
    expect(isValidIsoDate("2028-02-29")).toBe(true);
    expect(isValidIsoDate("2026-02-29")).toBe(false);
    expect(isValidIsoDate("2026-2-1")).toBe(false);
    expect(() => monthOf("2026-02-30")).toThrow(RangeError);
    expect(() => weekday("nope")).toThrow(RangeError);
  });

  it("días del mes", () => {
    expect(daysInMonth("2026-02")).toBe(28);
    expect(daysInMonth("2028-02")).toBe(29);
    expect(daysInMonth("2026-12")).toBe(31);
    const dates = monthDates("2026-04");
    expect(dates).toHaveLength(30);
    expect(dates[0]).toBe("2026-04-01");
    expect(dates[29]).toBe("2026-04-30");
  });

  it("día de la semana (0 = domingo)", () => {
    expect(weekday("2026-12-01")).toBe(2); // martes
    expect(weekday("2026-12-06")).toBe(0); // domingo
  });

  it("suma meses cruzando años", () => {
    expect(addMonths("2026-11", 2)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-05", 0)).toBe("2026-05");
    expect(addMonthsToDate("2026-11-30", 3)).toBe("2027-02-28");
    expect(addMonthsToDate("2026-10-15", 3)).toBe("2027-01-15");
  });

  it("días laborables y divisor", () => {
    // Diciembre 2026 empieza en martes: 23 días de lunes a viernes.
    expect(workingDaysInMonth("2026-12", config())).toBe(23);
    const withHolidays = config((c) => {
      c.dayDivisorMode = "WORKING_DAYS";
      c.holidays = ["2026-12-08", "2026-12-25", "2026-12-26"]; // el 26 es sábado: no resta
    });
    expect(workingDaysInMonth("2026-12", withHolidays)).toBe(21);
    expect(dayDivisor("2026-12", withHolidays)).toBe(21);
    expect(dayDivisor("2026-12", config())).toBe(21);
    expect(
      dayDivisor(
        "2026-12",
        config((c) => (c.fixedDivisor = 22)),
      ),
    ).toBe(22);
  });

  it("el divisor nunca es 0", () => {
    const sundaysOnly = config((c) => {
      c.dayDivisorMode = "WORKING_DAYS";
      c.workingWeekdays = [0];
      c.holidays = ["2026-12-06", "2026-12-13", "2026-12-20", "2026-12-27"];
    });
    expect(dayDivisor("2026-12", sundaysOnly)).toBe(1);
  });
});
