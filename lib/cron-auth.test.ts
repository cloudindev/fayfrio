import { describe, expect, it } from "vitest";
import { isValidCronAuth } from "@/lib/cron-auth";

const SECRET = "s".repeat(40);
describe("isValidCronAuth", () => {
  it("acepta el secreto correcto", () =>
    expect(isValidCronAuth(`Bearer ${SECRET}`, SECRET)).toBe(true));
  it.each([null, "", SECRET, `Bearer ${SECRET}x`, `Basic ${SECRET}`, "Bearer "])(
    "rechaza %j",
    (h) => expect(isValidCronAuth(h, SECRET)).toBe(false),
  );
  it("rechaza si el secreto configurado es demasiado corto", () =>
    expect(isValidCronAuth("Bearer abc", "abc")).toBe(false));
});
