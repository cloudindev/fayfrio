# Integración Sesame HR

Fuente: documentación oficial https://apidocs.sesametime.com (consultada el 2026-12-14).
Se usan los endpoints vigentes `/core/v3` y `/schedule/v1` (la API v4 aún no ofrece listado
de empleados ni de fichajes).

## Autenticación

- Cabecera `Authorization: Bearer <token>`.
- El token lo crea un administrador en Sesame → Configuración → Integraciones → API.
- Base URL `https://api-{region}.sesametime.com`; por defecto `eu1`. La región de la cuenta
  aparece en la pantalla de tokens. Configurable en `SESAME_API_BASE_URL`.
- Comprobación del token: `GET /core/v3/info`.

## Empleados: `GET /core/v3/employees`

- Paginado con `page` y `limit`. Filtros: `code`, `integrationCode`, `dni`, `email`, `status`.
- Por defecto solo devuelve empleados activos.
- Campos que usamos: `id` (uuid), `firstName`, `lastName`, `email`, `code`, `integrationCode`,
  `nid`, `status`.
- El mapeo chofer ↔ Sesame guarda el `id` (uuid) del empleado.

## Fichajes: `GET /schedule/v1/work-entries`

- Parámetros: `employeeId` (uno solo), `from`, `to` (`Y-m-d`), `limit` (por defecto 20),
  `page`, `onlyReturn`.
- Campos de cada entrada: `id`, `employee{id,…}`, `workEntryType` (`work` | `pause`),
  `workEntryIn{date}`, `workEntryOut{date}` (puede ser null si sigue abierta), `workedSeconds`,
  `deletedAt`.
- Las fechas van en ISO 8601 con desplazamiento (`2026-03-02T08:01:00+01:00`).

## Horas trabajadas vs previstas: `GET /schedule/v1/reports/worked-hours`

- Parámetros: `employeeIds[in]` (uuids separados por comas), `from`, `to` (obligatorios),
  `limit`, `page`.
- Respuesta `data[]: { employeeId, secondsWorked, secondsToWork, secondsBalance }`, agregada
  sobre todo el rango. Para tener el dato de un día se llama con `from = to = día`.
- Horas extra del día = `max(0, secondsWorked − secondsToWork)`.

## Paginación, límites y errores

- Sobre: `{ data: [...], meta: { currentPage, lastPage, total, perPage } }`.
- Límite de uso: 1.000 peticiones por minuto por empresa. Al superarlo, 429
  `rate_limit_exceeded`.
- El formato del cuerpo de error varía según el endpoint, así que el parser es defensivo.

## Sin verificar en la documentación

- Si `from`/`to` son inclusivos y sobre qué fecha filtran.
- La zona horaria exacta de los desplazamientos.
- El `limit` máximo en v1/v3.
