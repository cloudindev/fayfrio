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
pnpm db:local                # (opcional) PostgreSQL 17 local en :54322, sin Docker
pnpm db:deploy               # aplica las migraciones a la BD de DATABASE_URL
SEED_DEMO=1 pnpm db:seed     # configuración, camiones, choferes, un usuario por rol y partes de demo
pnpm dev                     # http://localhost:3000
```

El seed escribe las contraseñas de los usuarios en `.credenciales-<host>.txt` (ignorado por git).
Usuarios: `admin@fayfrio.local`, `trafico@fayfrio.local` y
`chofer1@fayfrio.local`. Con `INTEGRATIONS_MODE=mock` la sincronización genera datos simulados.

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

## Despliegue

Ver [docs/despliegue.md](docs/despliegue.md) (Vercel + Supabase, cron, seed de producción),
[docs/copias-de-seguridad.md](docs/copias-de-seguridad.md) y la
[lista de puesta en marcha](docs/puesta-en-marcha.md). En resumen: cada push a `main` despliega en
Vercel, que aplica las migraciones en producción; Vercel Cron sincroniza cada noche a las 02:00 de
Madrid; GitHub Actions ejecuta la CI y la copia de seguridad nocturna cifrada.

## Funcionalidad

| Rol             | Qué puede hacer                                                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Administrador   | Todo: importes y reglas (versionados), choferes, camiones, usuarios, integraciones, ajustes, cierre y reapertura de meses, exportación, auditoría |
| Jefe de tráfico | Panel del día, partes diarios (KPIs manuales, correcciones con motivo, fotos), hojas mensuales, liquidaciones (lectura), sincronizar              |
| Chofer          | «Mi mes» (solo su propio mes, en lectura), si el administrador lo activa                                                                          |

- **Hoy**: estado de cada chofer (completo, por revisar, incidencias, sin sincronizar).
- **Parte diario**: datos automáticos editables con motivo (la sincronización ya no los pisa),
  valoración de los 6 KPIs manuales con botones grandes, vista previa del importe en vivo.
- **Hoja mensual**: KPIs × días como la hoja de FayFrio, con el motivo de cada celda; ajustes
  (golpe, rotura, reiteración automática, infracciones, sanciones de varios meses, material pendiente).
- **Liquidaciones**: cierre del mes (congela importes), reapertura con motivo, Excel y PDF.
- **Auditoría**: cada cambio manual y de configuración, con valor anterior y nuevo, exportable a CSV.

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
| `pnpm db:local`      | PostgreSQL 17 local (embedded-postgres) en el puerto 54322       |

Los E2E usan su propia BD (`E2E_DATABASE_URL`, por defecto `fayfrio_e2e` en el PostgreSQL local):
la vacían, la migran y la siembran en cada ejecución. La primera vez:
`pnpm exec playwright install chromium`. Cubren el login con 2FA, permisos por rol, el parte diario
(escritorio y 375 px), el cierre de mes con exportación y reapertura, y el cambio de importes.

## Estructura

```
app/(auth)/             Login y segundo factor
app/(staff)/            Oficina: hoy, partes, choferes, liquidaciones, sincronizaciones, configuración, auditoría
app/(driver)/           «Mi mes» del chofer
app/api/                auth, health, cron/sync, export, uploads/files (fotos), audit/export
components/             UI de la app (components/ui = shadcn/ui)
lib/env.ts              Variables de entorno validadas con Zod
lib/db.ts               Cliente Prisma único (lib/db-config.ts: TLS con la CA de Supabase)
lib/auth/               Better Auth: servidor, cliente y roles/permisos
lib/format.ts           Formato es-ES de importes (céntimos → "1.234,56 €") y fechas
lib/kpi-engine/         Motor de cálculo puro (sin BD ni fechas del sistema)
lib/server/             Servicios de servidor (partes, meses, ajustes, sync…) con auditoría
lib/integrations/       Clientes OptimoRoute y Sesame (reales y simulados)
lib/export/             Excel y PDF de la liquidación
lib/generated/          Cliente Prisma generado (no versionado)
prisma/                 Esquema, migraciones y seed
scripts/                Build de Vercel
e2e/                    Tests Playwright
tests/fixtures/         Datos de referencia (hoja de pagos de ejemplo)
docs/                   Pendientes, despliegue, copias, puesta en marcha, APIs
docs/github-workflows/  CI y copia nocturna (pendientes de mover a .github/workflows)
```

## Seguridad y privacidad

- **Sin registro público**: las cuentas las crea un administrador. 2FA TOTP opcional para cualquier usuario (Cuenta → Seguridad).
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
