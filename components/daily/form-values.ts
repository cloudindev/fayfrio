import type { DailyFormValues } from "@/components/daily/daily-report-form";
import type { DailyRecordFull } from "@/lib/server/daily";

interface DriverDefaults {
  defaultTruckId: string | null;
  defaultTransit: DailyFormValues["transitType"];
  defaultZone: DailyFormValues["zone"];
}

/** Valores iniciales del formulario: el parte guardado o, si no hay, los datos por defecto del chofer. */
export function dailyFormValues(
  record: DailyRecordFull | null,
  driver: DriverDefaults,
): DailyFormValues {
  if (record) {
    return {
      worked: record.worked,
      truckId: record.truckId,
      deliveries: record.deliveries,
      pendingDeliveries: record.pendingDeliveries,
      justifiedPendingDeliveries: record.justifiedPendingDeliveries,
      transitType: record.transitType,
      zone: record.zone,
      loadingMinutes: record.loadingMinutes,
      platformExcessMinutes: record.platformExcessMinutes,
      unloadingMinutes: record.unloadingMinutes,
      plannedEndMinutes: record.plannedEndMinutes,
      actualEndMinutes: record.actualEndMinutes,
      overtimeMinutes: record.overtimeMinutes,
      notes: record.notes,
      manual: Object.fromEntries(
        record.manualEntries.map((e) => [
          e.kpi,
          { status: e.status, incidents: e.incidents, note: e.note, photoKey: e.photoKey },
        ]),
      ),
    };
  }
  return {
    worked: true,
    truckId: driver.defaultTruckId,
    deliveries: null,
    pendingDeliveries: null,
    justifiedPendingDeliveries: null,
    transitType: driver.defaultTransit,
    zone: driver.defaultZone,
    loadingMinutes: null,
    platformExcessMinutes: null,
    unloadingMinutes: null,
    plannedEndMinutes: null,
    actualEndMinutes: null,
    overtimeMinutes: null,
    notes: null,
    manual: {},
  };
}

type TruckOption = { id: string; plate: string; pallets: number };

/** Camiones activos; si el parte ya tenía uno inactivo, se añade para poder mostrarlo. */
export function truckOptions(
  trucks: TruckOption[],
  record: { truck: TruckOption | null } | null,
): TruckOption[] {
  const options = trucks.map((t) => ({ id: t.id, plate: t.plate, pallets: t.pallets }));
  const current = record?.truck;
  if (current && !options.some((t) => t.id === current.id)) {
    options.push({ id: current.id, plate: current.plate, pallets: current.pallets });
  }
  return options;
}
