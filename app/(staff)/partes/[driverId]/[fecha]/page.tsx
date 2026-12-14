import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DailyReportForm, type DailyFormValues } from "@/components/daily/daily-report-form";
import { can } from "@/lib/auth/permissions";
import { requirePagePermission } from "@/lib/auth/session";
import { todayInMadrid } from "@/lib/dates";
import { dayDivisor, isValidIsoDate, monthOf } from "@/lib/kpi-engine/calendar";
import { getDailyReport } from "@/lib/server/daily";
import { getConfigForMonth } from "@/lib/server/kpi-config";
import { getStorage } from "@/lib/storage";

export const metadata: Metadata = { title: "Parte diario" };

export default async function DailyReportPage({
  params,
}: {
  params: Promise<{ driverId: string; fecha: string }>;
}) {
  const user = await requirePagePermission({ dailyRecord: ["read"] });
  const { driverId, fecha } = await params;
  if (!isValidIsoDate(fecha) || fecha > todayInMadrid()) notFound();

  const [{ driver, record, trucks, closed }, config] = await Promise.all([
    getDailyReport(driverId, fecha),
    getConfigForMonth(monthOf(fecha)),
  ]);
  if (!driver) notFound();

  const initial: DailyFormValues = record
    ? {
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
      }
    : {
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

  // Trucks inactivos: si el parte ya tenía uno, se muestra igualmente.
  const truckOptions = trucks.map((t) => ({ id: t.id, plate: t.plate, pallets: t.pallets }));
  if (record?.truck && !truckOptions.some((t) => t.id === record.truck!.id)) {
    truckOptions.push({
      id: record.truck.id,
      plate: record.truck.plate,
      pallets: record.truck.pallets,
    });
  }

  return (
    <DailyReportForm
      key={`${driverId}-${fecha}-${record?.updatedAt.getTime() ?? 0}`}
      driver={{ id: driver.id, name: driver.name }}
      date={fecha}
      today={todayInMadrid()}
      initial={initial}
      trucks={truckOptions}
      config={config.values}
      divisor={dayDivisor(monthOf(fecha), config.values)}
      synced={record?.syncedAt != null}
      overridden={record?.manuallyOverridden ?? []}
      pendingReasons={record?.pendingReasons ?? null}
      status={record?.status ?? null}
      readOnly={closed || !can(user, { dailyRecord: ["update"] })}
      closed={closed}
      photosEnabled={getStorage() !== null}
    />
  );
}
