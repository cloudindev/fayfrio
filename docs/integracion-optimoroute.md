# Integración OptimoRoute

Fuente: API Reference v1.37, https://optimoroute.com/api/ (consultada el 2026-12-14).

## General

- Base URL `https://api.optimoroute.com/v1/<método>`. Clave en la query: `?key=AUTH_KEY`.
  Se genera en OptimoRoute → Administration → Settings → WS API.
- Las lecturas son GET, salvo algunas masivas que son POST con cuerpo JSON
  (`get_completion_details`, `search_orders`, `get_orders`).
- Máximo **5 peticiones concurrentes** por cuenta o IP. Al superarlo devuelve
  `ERR_TOO_MANY_CONNECTIONS`.
- Máximo 500 pedidos por llamada.
- Errores: `{ success: false, code, message }`. Códigos: `AUTH_KEY_MISSING`,
  `AUTH_KEY_UNKNOWN`, `MALFORMED_REQUEST`, `ERR_MISSING_MAND_FIELD`,
  `ERR_INVALID_PARAM_FORMAT`, `ERR_TOO_MANY_CONNECTIONS`, `ERR_INTERNAL`.
- Pueden aparecer campos nuevos: los esquemas Zod ignoran lo que no conocen.
- Formatos de fecha y hora:
  - `scheduledAtDt` / `arrivalTimeDt`: `"YYYY-mm-dd HH:MM:SS"`, sin zona.
  - Objeto Time: `{ unixTimestamp, utcTime, localTime }`. Usamos `unixTimestamp`.

## `GET get_routes?date=YYYY-MM-DD`

- Respuesta `{ success, routes[] }`. Cada ruta trae:
  - Chofer: `driverExternalId`, `driverSerial`, `driverName`.
  - Vehículo: `vehicleRegistration`, `vehicleLabel`.
  - `duration` (minutos), `distance` (km) y `stops[]`.
- Cada parada (`stop`): `stopNumber`, `orderNo`, `id`, `scheduledAt` (`HH:MM`), `scheduledAtDt`,
  `arrivalTimeDt`, `travelTime` (s), `distance` (m), y `type` opcional (`break` | `depot`).
- La documentación pone los campos como obligatorios, pero los ejemplos traen `null` en algunos:
  los tratamos como opcionales o anulables.
- **No hay hora de fin planificada ni hora de inicio de la ruta.**

## `POST get_completion_details` (body `{ orders: [{ id }] }`, máximo 500)

- Respuesta `{ success, orders[]: { success, id|orderNo, code?, message?, data? } }`.
- `data`:
  - `status`: `unscheduled` | `scheduled` | `on_route` | `servicing` | `success` | `failed` |
    `rejected` | `cancelled`.
  - `startTime` / `endTime`: objeto Time.
  - `form.note`: texto libre.
- **No hay motivo de fallo estructurado.** Usamos `form.note` como motivo.

## Otros endpoints

- `search_orders`: por `dateRange`, con `customFields` de pedido.
- `get_events`: eventos como `end_route`, pero solo de las rutas en vivo.
- No existe endpoint para listar choferes ni vehículos.

## Cómo calculamos cada dato del día

| Dato            | Cálculo                                                                                                                |
| --------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Chofer          | `driverSerial` (o `driverExternalId`). Es el ID que se mapea en Configuración.                                         |
| Camión          | `vehicleRegistration` (matrícula) o `vehicleLabel` → `Truck.optimorouteVehicleId` o matrícula.                         |
| Nº de entregas  | Paradas sin `type` (se excluyen `break` y `depot`).                                                                    |
| Pendientes      | Pedidos con `status` distinto de `success` (`failed`, `rejected`, `cancelled`, o sin completar). Motivo = `form.note`. |
| Fin planificado | ⚠️ Estimado: `scheduledAtDt` de la última parada de entrega + `fixedServiceMinutes` (configurable).                    |
| Fin real        | Mayor `endTime` de los pedidos completados, o salida en Sesame si está configurado así.                                |
| Zona y tránsito | ⚠️ No existen en rutas. Salen de la zona por defecto del chofer, editables en el parte.                                |
