# Lista de puesta en marcha

## Antes de usarla con datos reales

- [ ] **Rotar credenciales** compartidas durante el desarrollo: token de GitHub (PAT) y contraseña de
      la BD de Supabase. Actualiza `DATABASE_URL`/`DIRECT_URL` en Vercel y `BACKUP_DATABASE_URL` en GitHub.
- [ ] Firmar los **DPA** (encargo de tratamiento) con Vercel y Supabase. Revisar el punto 27 de
      [pendientes.md](pendientes.md) con FayFrio.
- [ ] Desactivar la **Data API** de Supabase.
- [ ] Dominio propio (opcional): añadirlo en Vercel y cambiar `APP_URL` y `BETTER_AUTH_URL`.

## Configuración

- [ ] Ejecutar el seed de producción (`SEED_CATALOG=0`, ver [despliegue.md](despliegue.md)) con
      los emails reales del administrador y del jefe de tráfico.
- [ ] (Recomendado) El administrador activa 2FA en Cuenta → Seguridad y guarda los códigos de recuperación.
- [ ] Revisar **Configuración → Importes y reglas** con FayFrio, sobre todo los puntos ⚠️ de
      [pendientes.md](pendientes.md).
- [ ] Dar de alta los **camiones** (matrícula, palés e ID de vehículo en OptimoRoute).
- [ ] Dar de alta los **choferes** con su ID de OptimoRoute y de Sesame, y su camión, zona y tránsito
      por defecto. «Ver empleados» en Integraciones lista los IDs de Sesame.
- [ ] Crear los **usuarios** (jefes de tráfico y, si se activa «Mi mes», un usuario por chofer).

## Integraciones

- [ ] Guardar la clave de **OptimoRoute** y el token de **Sesame** en Configuración → Integraciones y
      pulsar «Probar conexión».
- [ ] Poner `INTEGRATIONS_MODE=live` en Vercel y redesplegar.
- [ ] Sincronizar a mano un día reciente (Sincronizaciones → «Sincronizar ahora») y revisar los partes
      con el jefe de tráfico. Comprobar que no quedan choferes ni vehículos «sin mapear».

## Fotos y copias

- [ ] Crear los buckets privados `incidencias` y `backups` en Supabase Storage y sus claves S3.
- [ ] En Vercel: `STORAGE_DRIVER=s3` y las variables `S3_*` → la subida de fotos se activa.
- [ ] Activar los workflows de `docs/github-workflows/` (CI y copia).
- [ ] En GitHub: los secretos `BACKUP_*`, lanzar la copia a mano y ensayar una restauración.

## Validación final

- [ ] Confirmar con FayFrio los puntos 7 y 32–34 de `docs/pendientes.md` (diferencias entre la hoja
      de ejemplo de 272,72 € y la configuración por defecto).
- [ ] Mes en paralelo: rellenar un mes en la app y en la hoja actual, y comparar las liquidaciones
      antes de cerrar el primer mes real.
- [ ] Monitor externo (p. ej. UptimeRobot) sobre `/api/health`.
- [ ] Decidir con FayFrio si se activa la vista «Mi mes» para los choferes.
