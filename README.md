# FayFrio KPI

Aplicación web privada desarrollada por **Cloudin Hosting S.L.** para **FayFrio**. Sustituye la hoja
mensual de _Indicadores de Calidad_ de los choferes: registro diario de KPIs, datos automáticos de
OptimoRoute (rutas y entregas) y Sesame HR (fichajes), valoración del jefe de tráfico y cálculo de la
bonificación diaria y mensual, con liquidación exportable a PDF y Excel.

Interfaz en español (es-ES), importes en EUR (`1.234,56 €`), zona horaria `Europe/Madrid`.
Todos los datos y copias se quedan en la UE (OVHcloud).

## Stack

| Capa          | Tecnología                                                       |
| ------------- | ---------------------------------------------------------------- |
| Framework     | Next.js 15 (App Router, Server Components, Server Actions)       |
| Lenguaje      | TypeScript estricto (`noUncheckedIndexedAccess`)                 |
| UI            | Tailwind CSS v4 + shadcn/ui (Radix)                              |
| Base de datos | MySQL 8 + Prisma 7 (adaptador `@prisma/adapter-mariadb`)         |
| Autenticación | Better Auth (email + contraseña, roles, 2FA TOTP)                |
| Validación    | Zod                                                              |
| Tests         | Vitest (unitarios) + Playwright (E2E, escritorio y móvil 375 px) |
| Despliegue    | Docker (`output: "standalone"`) + docker-compose                 |

## Requisitos

- Node.js 22 (`.nvmrc`) y pnpm 9 (`corepack enable`)
- MySQL 8 (local o con Docker)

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

### Base de datos

**Opción A: MySQL local.** Crea la base de datos y el usuario, y apunta `DATABASE_URL` a ellos:

```sql
CREATE DATABASE fayfrio CHARACTER SET utf8mb4;
CREATE USER 'fayfrio'@'127.0.0.1' IDENTIFIED BY 'cambia-esto';
GRANT ALL ON fayfrio.* TO 'fayfrio'@'127.0.0.1';
-- `prisma migrate dev` crea una BD temporal ("shadow") para comparar esquemas:
GRANT CREATE, ALTER, DROP, REFERENCES ON *.* TO 'fayfrio'@'127.0.0.1';
```

**Opción B: Docker.** Levanta MySQL 8.4, aplica migraciones y arranca la app:

```bash
docker compose up -d --build     # app en http://127.0.0.1:3000
docker compose up -d db          # solo la BD (para desarrollar con `pnpm dev`)
```

`DATABASE_URL` lleva `?allowPublicKeyRetrieval=true`: MySQL 8 usa `caching_sha2_password` y, sin
TLS (red interna de Docker o localhost), el driver necesita pedir la clave pública al servidor.

## Scripts

| Script               | Qué hace                                                         |
| -------------------- | ---------------------------------------------------------------- |
| `pnpm dev`           | Servidor de desarrollo (Turbopack)                               |
| `pnpm build`         | Build de producción (`.next/standalone`)                         |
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
lib/db.ts               Cliente Prisma único
lib/auth/               Better Auth: servidor, cliente y roles/permisos
lib/format.ts           Formato es-ES de importes (céntimos → "1.234,56 €") y fechas
lib/kpi-engine/         Motor de cálculo puro (Fase 1)
lib/integrations/       Adaptadores OptimoRoute y Sesame (Fase 4)
lib/generated/          Cliente Prisma generado (no versionado)
prisma/                 Esquema, migraciones y seed
e2e/                    Tests Playwright
tests/fixtures/         Datos de referencia (hoja de pagos de ejemplo)
docs/                   Documentación (pendientes, despliegue)
```

## Seguridad y privacidad

- **Sin registro público**: las cuentas las crea un administrador. 2FA TOTP obligatorio para ADMIN.
- **Sesiones** en cookies `httpOnly`, `secure` (en producción) y `sameSite=lax`.
- **CSRF**: Better Auth rechaza peticiones con un `Origin` que no sea `APP_URL`, y Next.js
  comprueba el origen en las Server Actions.
- **Rate limiting** en BD: 5 intentos/minuto en login y verificación 2FA.
- **Cabeceras** (CSP, HSTS, X-Frame-Options, etc.) en `next.config.ts`.
- **Sin telemetría**: Next.js, Prisma y Better Auth desactivados (`.env.example`, `Dockerfile`).
- **Fuentes locales** (paquete `geist`): sin llamadas a Google Fonts.
- Los permisos se comprueban siempre en servidor, nunca solo en la interfaz.

## Monitorización

`GET /api/health` devuelve `200 {"status":"ok","db":"ok"}`, o `503` si la base de datos no responde.
El contenedor `app` lo usa como `HEALTHCHECK`.
