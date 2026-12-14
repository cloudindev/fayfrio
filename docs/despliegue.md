# Despliegue: GitHub + Vercel + Supabase

Sustituye al despliegue en OVH con Docker y Nginx del encargo original (decisión de Cloudin).

```
GitHub (cloudindev/fayfrio) ──push a main──▶ Vercel (build + migraciones) ──▶ fayfrio.vercel.app
                                                │  funciones en dub1 (Dublín)
                                                ▼
                                     Supabase PostgreSQL 17 (eu-west-1)
                                     Supabase Storage (fotos y copias, S3)
GitHub Actions: CI (lint, tipos, tests, E2E) y copia de seguridad nocturna
```

## 1. Supabase

1. Proyecto en la región **eu-west-1**.
2. Project Settings → Data API: **desactívala** (la app no la usa). En cualquier caso, todas las
   tablas tienen RLS activado y sin políticas.
3. Cadenas de conexión: usa siempre el **pooler compartido**:
   - `DATABASE_URL`: modo transacción, puerto **6543**.
   - `DIRECT_URL`: modo sesión, puerto **5432** (migraciones y copias).
4. Storage: crea dos buckets **privados**, `incidencias` (fotos) y `backups` (copias). En Storage →
   S3 Connection genera un par de claves de acceso.

## 2. Vercel

1. Importa el repo. Framework: Next.js. La región `dub1` y el cron vienen en `vercel.json`.
2. Variables de entorno (Production): las de `.env.example`. Valores clave:

   | Variable                            | Valor                                                                            |
   | ----------------------------------- | -------------------------------------------------------------------------------- |
   | `APP_URL`, `BETTER_AUTH_URL`        | `https://fayfrio.vercel.app` (o el dominio final), sin barra final               |
   | `DATABASE_URL` / `DIRECT_URL`       | pooler de Supabase, puertos 6543 / 5432                                          |
   | `BETTER_AUTH_SECRET`, `CRON_SECRET` | `openssl rand -base64 48`                                                        |
   | `ENCRYPTION_KEY`                    | `openssl rand -base64 32` (**no cambiarla**: cifra las claves de API)            |
   | `STORAGE_DRIVER=s3` + `S3_*`        | endpoint `https://<ref>.storage.supabase.co/storage/v1/s3`, bucket `incidencias` |
   | `INTEGRATIONS_MODE`                 | `mock` hasta tener las claves; luego `live`                                      |

3. Cada push a `main` despliega. El build (`scripts/vercel-build.mjs`) aplica
   `prisma migrate deploy` **solo en producción** y después compila.
4. **Cron**: Vercel llama a `/api/cron/sync` con `Authorization: Bearer $CRON_SECRET` a las 00:00 y
   01:00 UTC. Solo se ejecuta la que cae a las 02:00 de Madrid, y sincroniza el día anterior.
   Para lanzarlo a mano:

   ```bash
   curl -H "Authorization: Bearer $CRON_SECRET" "https://fayfrio.vercel.app/api/cron/sync?force=1&fecha=2027-01-15"
   ```

5. Los commits deben ir firmados por un miembro del equipo de Vercel; si no, Vercel bloquea el
   despliegue.

## 3. Datos iniciales (una sola vez)

Desde un equipo de confianza, con las variables de producción exportadas:

```bash
DATABASE_URL="<pooler 5432>" SEED_CATALOG=0 \
SEED_ADMIN_EMAIL=admin@empresa.es SEED_TRAFFIC_EMAIL=trafico@empresa.es pnpm db:seed
```

Crea la configuración de importes por defecto y los usuarios administrador y jefe de tráfico. Las
contraseñas aleatorias quedan en `.credenciales-<host>.txt` (fuera de git). Entrégalas por un canal
seguro y borra el fichero. El administrador tendrá que activar 2FA al entrar.

## 4. GitHub Actions (activar: ver docs/github-workflows/README.md)

- `ci.yml`: lint, tipos, tests con cobertura, build y E2E en cada push y PR.
- `backup.yml`: copia nocturna cifrada (ver [copias-de-seguridad.md](copias-de-seguridad.md)).

## 5. Comprobaciones tras desplegar

- `GET /api/health` → `{"status":"ok","db":"ok"}` (sirve para la monitorización externa).
- `/login` carga y `/api/cron/sync` sin cabecera responde 401.
- Configuración → Integraciones → «Probar conexión» para cada proveedor.
- Sincronizaciones: aparece la ejecución de la noche anterior.
