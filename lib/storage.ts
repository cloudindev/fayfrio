import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { env } from "@/lib/env";
import { PHOTO_KEY_RE } from "@/lib/validation/daily";

export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
export const PHOTO_TYPES: Record<string, "jpg" | "png" | "webp"> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const CONTENT_TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

export interface Storage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<{ body: Buffer; contentType: string } | null>;
}

/** Comprueba los "magic bytes" para no fiarse solo del Content-Type del navegador. */
export function sniffImage(body: Buffer): "jpg" | "png" | "webp" | null {
  if (body.length > 3 && body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff) return "jpg";
  if (
    body.length > 8 &&
    body.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return "png";
  if (
    body.length > 12 &&
    body.toString("ascii", 0, 4) === "RIFF" &&
    body.toString("ascii", 8, 12) === "WEBP"
  )
    return "webp";
  return null;
}

export function newPhotoKey(month: string, ext: "jpg" | "png" | "webp"): string {
  return `incidencias/${month}/${randomBytes(12).toString("hex")}.${ext}`;
}

function assertKey(key: string) {
  if (!PHOTO_KEY_RE.test(key)) throw new Error("Clave de fichero inválida");
}

class LocalStorage implements Storage {
  constructor(private readonly root: string) {}
  async put(key: string, body: Buffer) {
    assertKey(key);
    const file = path.join(this.root, key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, body);
  }
  async get(key: string) {
    assertKey(key);
    try {
      const body = await readFile(path.join(this.root, key));
      return {
        body,
        contentType: CONTENT_TYPES[key.split(".").pop() as keyof typeof CONTENT_TYPES],
      };
    } catch {
      return null;
    }
  }
}

class S3Storage implements Storage {
  private readonly client: S3Client;
  constructor(
    private readonly bucket: string,
    endpoint: string,
    region: string,
    accessKeyId: string,
    secretAccessKey: string,
  ) {
    this.client = new S3Client({
      endpoint,
      region,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
    });
  }
  async put(key: string, body: Buffer, contentType: string) {
    assertKey(key);
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }),
    );
  }
  async get(key: string) {
    assertKey(key);
    try {
      const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      const bytes = await res.Body?.transformToByteArray();
      if (!bytes) return null;
      return {
        body: Buffer.from(bytes),
        contentType: res.ContentType ?? "application/octet-stream",
      };
    } catch {
      return null;
    }
  }
}

/**
 * Almacenamiento configurado, o null si no hay ninguno utilizable.
 * En Vercel el disco no es persistente: sin S3 no se pueden subir fotos.
 */
export function getStorage(): Storage | null {
  const e = env();
  if (e.STORAGE_DRIVER === "s3") {
    return new S3Storage(
      e.S3_BUCKET!,
      e.S3_ENDPOINT!,
      e.S3_REGION!,
      e.S3_ACCESS_KEY_ID!,
      e.S3_SECRET_ACCESS_KEY!,
    );
  }
  if (process.env.VERCEL) return null;
  return new LocalStorage(path.resolve(e.STORAGE_LOCAL_DIR));
}
