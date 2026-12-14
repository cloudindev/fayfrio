import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, maskSecret } from "@/lib/crypto";

const key = randomBytes(32).toString("base64");

describe("cifrado de claves de API", () => {
  it("cifra y descifra; cada cifrado es distinto", () => {
    const a = encryptSecret("clave-secreta-123", key);
    const b = encryptSecret("clave-secreta-123", key);
    expect(a).not.toBe(b);
    expect(a).not.toContain("clave");
    expect(decryptSecret(a, key)).toBe("clave-secreta-123");
  });

  it("falla con otra clave o datos manipulados", () => {
    const payload = encryptSecret("x", key);
    expect(() => decryptSecret(payload, randomBytes(32).toString("base64"))).toThrow();
    const tampered = Buffer.from(payload, "base64");
    tampered[tampered.length - 1]! ^= 1;
    expect(() => decryptSecret(tampered.toString("base64"), key)).toThrow();
    expect(() => decryptSecret("abc", key)).toThrow("Secreto cifrado inválido");
    expect(() => encryptSecret("x", "corta")).toThrow("32 bytes");
  });

  it("enmascara", () => {
    expect(maskSecret("abcd")).toBe("••••••••abcd");
  });
});
