# FayFrio KPI

Aplicación web privada desarrollada por **Cloudin Hosting S.L.** para **FayFrio**. Sustituye la hoja
mensual de _Indicadores de Calidad_ de los choferes: registro diario de KPIs, datos automáticos de
OptimoRoute (rutas y entregas) y Sesame HR (fichajes), valoración del jefe de tráfico y cálculo de la
bonificación diaria y mensual, con liquidación exportable a PDF y Excel.

Interfaz en español (es-ES), importes en EUR (`1.234,56 €`), zona horaria `Europe/Madrid`.
Alojamiento: Vercel (funciones en `dub1`, Dublín) + Supabase (PostgreSQL en `eu-west-1`, Irlanda).

## Stack

| Capa          | Tecnología                                                         |
| ------------- | ------------------------------------------------------------------ |
| Framework     | Next.js 15 (App Router, Server Components, Server Actions)         |
| Lenguaje      | TypeScript estricto (`noUncheckedIndexedAccess`)                   |
| UI            | Tailwind CSS v4 + shadcn/ui (Radix)                                |
| Base de datos | Supabase PostgreSQL 17 + Prisma 7 (adaptador `@prisma/adapter-pg`) |
| Autenticación | Better Auth (email + contraseña, roles, 2FA TOTP)                  |
| Validación    | Zod                                                                |
| Tests         | Vitest (unitarios) + Playwright (E2E, escritorio y móvil 375 px)   |
| Despliegue    | Vercel (repo de GitHub `cloudindev/fayfrio`)                       |

## Requisitos

- Node.js 22 (`.nvmrc`) y pnpm 9 (`corepack enable`)
- Acceso al proyecto de Supabase (o un PostgreSQL local)

## Arranque en local

```bash
pnpm install                 # instala dependencias y genera el cliente Prisma
cp .env.example .env         # y rellena los secretos (ver abajo)
pnpm db:migrate              # aplica las migraciones a la BD de DATABASE_URL
pnpm db:seed                 # datos iniciales (a partir de la Fase 2)
pnpm dev                     # http://localhost:3000
```

Secretos para `.env`:

```bash
openssl rand -base64 48      # BETTER_AUTH_SECRET y CRON_SECRET
openssl rand -base64 32      # ENCRYPTION_KEY (exactamente 32 bytes)
```

### Base de datos (Supabase)

- **Siempre el pooler compartido** `aws-1-eu-west-1.pooler.supabase.com`: el host
  `db.<ref>.supabase.co` solo tiene IPv6 y Vercel no sale por IPv6.
- `DATABASE_URL` → modo transacción (puerto **6543**): lo usa la app.
- `DIRECT_URL` → modo sesión (puerto **5432**): lo usan las migraciones.
- **TLS verificado**: `pg` trata `sslmode=require` como `verify-full`, así que la app verifica
  el certificado contra la CA raíz de Supabase incluida en `lib/supabase-ca.ts`
  (ver `lib/db-config.ts`). Comprueba que su huella SHA-256 coincide con la del `prod-ca-2021.crt`
  que se descarga en Supabase → Project Settings → Database → SSL.
- **RLS activado en todas las tablas**, sin políticas. Supabase publica el esquema `public` por su
  Data API con la clave `anon`; así queda cerrada. Prisma conecta como propietario de las tablas y no
  se ve afectado. **Cada migración nueva debe activar RLS en las tablas que cree.** Mejor aún:
  desactiva la Data API en Supabase → Project Settings → Data API, porque la app no la usa.
- Para crear migraciones sin tocar la BD de producción, usa un proyecto de Supabase de desarrollo o
  un PostgreSQL local (`prisma migrate dev` necesita crear una BD temporal).

## Despliegue en Vercel

1. Importa el repo `cloudindev/fayfrio` en Vercel. Framework: Next.js. La región `dub1` viene en
   `vercel.json`.
2. Define las variables de `.env.example` en Project Settings → Environment Variables. `APP_URL` y
   `BETTER_AUTH_URL` = la URL de producción.
3. El build ejecuta `pnpm vercel-build` (`scripts/vercel-build.mjs`): en **producción** aplica
   `prisma migrate deploy` (necesita `DIRECT_URL`) y luego compila. En **previews** no migra.
4. Vercel no tiene disco persistente: las fotos de incidencias irán a Supabase Storage (compatible
   con S3, `STORAGE_DRIVER=s3`).

## Scripts

| Script               | Qué hace                                                         |
| -------------------- | ---------------------------------------------------------------- |
| `pnpm dev`           | Servidor de desarrollo (Turbopack)                               |
| `pnpm build`         | Build de producción                                              |
| `pnpm lint`          | ESLint sin avisos permitidos                                     |
| `pnpm typecheck`     | `tsc --noEmit`                                                   |
| `pnpm test`          | Tests unitarios (Vitest)                                         |
| `pnpm test:coverage` | Cobertura; el motor `lib/kpi-engine` exige ≥ 95 %                |
| `pnpm test:e2e`      | Playwright. Arranca `pnpm dev` en :3100 si no hay `E2E_BASE_URL` |
| `pnpm format`        | Prettier (con orden de clases Tailwind)                          |
| `pnpm db:migrate`    | Crea y aplica migraciones en desarrollo                          |
| `pnpm db:deploy`     | Aplica migraciones pendientes (producción)                       |
| `pnpm db:seed`       | Carga datos iniciales                                            |
| `pnpm db:studio`     | Prisma Studio                                                    |

La primera vez que ejecutes los E2E: `pnpm exec playwright install chromium`.

## Estructura

```
app/                    Rutas (App Router). api/auth (Better Auth), api/health (monitorización)
components/ui/          Componentes shadcn/ui
lib/env.ts              Variables de entorno validadas con Zod
lib/db.ts               Cliente Prisma único (lib/db-config.ts: TLS con la CA de Supabase)
lib/auth/               Better Auth: servidor, cliente y roles/permisos
lib/format.ts           Formato es-ES de importes (céntimos → "1.234,56 €") y fechas
lib/kpi-engine/         Motor de cálculo puro (Fase 1)
lib/integrations/       Adaptadores OptimoRoute y Sesame (Fase 4)
lib/generated/          Cliente Prisma generado (no versionado)
prisma/                 Esquema, migraciones y seed
scripts/                Build de Vercel
e2e/                    Tests Playwright
tests/fixtures/         Datos de referencia (hoja de pagos de ejemplo)
docs/                   Documentación (pendientes, despliegue)
```

## Seguridad y privacidad

- **Sin registro público**: las cuentas las crea un administrador. 2FA TOTP obligatorio para ADMIN.
- **Sesiones** en cookies `httpOnly`, `secure` (en producción) y `sameSite=lax`.
- **CSRF**: Better Auth rechaza peticiones con un `Origin` que no sea `APP_URL`, y Next.js
  comprueba el origen en las Server Actions.
- **Rate limiting** en BD: 5 intentos/minuto en login y verificación 2FA (por IP; Vercel fija `X-Forwarded-For`).
- **Cabeceras** (CSP, HSTS, X-Frame-Options, etc.) en `next.config.ts`.
- **Sin telemetría** de Next.js, Prisma y Better Auth (ver `.env.example`).
- **Fuentes locales** (paquete `geist`): sin llamadas a Google Fonts.
- Los permisos se comprueban siempre en servidor, nunca solo en la interfaz.

## Monitorización

`GET /api/health` devuelve `200 {"status":"ok","db":"ok"}`, o `503` si la base de datos no responde.
Úsalo en el monitor de disponibilidad.
