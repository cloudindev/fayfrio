import { describe, expect, it } from "vitest";
import { newPhotoKey, sniffImage } from "@/lib/storage";
import { PHOTO_KEY_RE } from "@/lib/validation/daily";

describe("fotos de incidencias", () => {
  it("reconoce JPEG, PNG y WebP por su firma", () => {
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0]))).toBe("jpg");
    expect(sniffImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe(
      "png",
    );
    expect(
      sniffImage(
        Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP"), Buffer.alloc(1)]),
      ),
    ).toBe("webp");
    expect(sniffImage(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
  });

  it("genera claves válidas", () => {
    expect(newPhotoKey("2026-12", "jpg")).toMatch(PHOTO_KEY_RE);
  });
});
