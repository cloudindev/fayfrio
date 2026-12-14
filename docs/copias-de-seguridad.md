# Copias de seguridad

## Qué se copia y dónde

- **Cada noche a las 03:30 UTC**, el workflow `.github/workflows/backup.yml` (de momento en `docs/github-workflows/`, ver su README) hace un `pg_dump` del esquema
  `public` (todos los datos de la app) en formato custom.
- La copia se **cifra con AES-256** (`openssl enc -aes-256-cbc -pbkdf2`, 200.000 iteraciones) usando
  `BACKUP_PASSPHRASE`.
- Se sube al bucket privado `backups` de Supabase Storage (UE), en `db/fayfrio-<fecha>.dump.enc`.
- Se **borran las copias de más de 30 días**.
- Además, Supabase guarda sus propias copias diarias según el plan (en Pro, 7 días con restauración
  desde el panel).

Secretos del repositorio (Settings → Secrets and variables → Actions): `BACKUP_DATABASE_URL` (pooler,
puerto 5432), `BACKUP_PASSPHRASE`, `BACKUP_S3_ENDPOINT`, `BACKUP_S3_REGION`, `BACKUP_S3_BUCKET`,
`BACKUP_S3_ACCESS_KEY_ID` y `BACKUP_S3_SECRET_ACCESS_KEY`.

> Guarda `BACKUP_PASSPHRASE` también **fuera de GitHub** (gestor de contraseñas de Cloudin). Sin ella
> las copias no se pueden descifrar.

Para lanzar una copia a mano: Actions → «Copia de seguridad de la BD» → Run workflow.

## Restaurar

1. Descarga la copia del bucket (panel de Supabase Storage o `aws s3 cp`).
2. Descífrala:

   ```bash
   openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE \
     -in fayfrio-2027-01-15T033000Z.dump.enc -out fayfrio.dump
   ```

3. **Ensaya primero en una BD vacía** (otro proyecto de Supabase o un PostgreSQL 17 local):

   ```bash
   pg_restore --dbname="$DESTINO" --no-owner --no-privileges --clean --if-exists fayfrio.dump
   ```

4. Comprueba que el número de partes y liquidaciones cuadra, y solo entonces restaura en producción
   (con la app en mantenimiento: pausa el proyecto en Vercel).
5. Después de restaurar sobre una BD nueva, vuelve a activar RLS: `pg_restore` lo conserva si la
   copia incluye las sentencias, pero compruébalo con
   `select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r';`.

**Ensayo de restauración**: una vez al trimestre, restaurar la última copia en un entorno de prueba y
anotar el resultado.
