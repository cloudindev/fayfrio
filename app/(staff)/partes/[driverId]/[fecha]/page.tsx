import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DailyReportForm } from "@/components/daily/daily-report-form";
import { dailyFormValues, truckOptions } from "@/components/daily/form-values";
import { can } from "@/lib/auth/permissions";
import { requirePagePermission } from "@/lib/auth/session";
import { todayInMadrid } from "@/lib/dates";
import { dayDivisor, isValidIsoDate, monthOf } from "@/lib/kpi-engine/calendar";
import { getDailyReport, isSelfReported } from "@/lib/server/daily";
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

  return (
    <DailyReportForm
      key={`${driverId}-${fecha}-${record?.updatedAt.getTime() ?? 0}`}
      driver={{ id: driver.id, name: driver.name }}
      date={fecha}
      today={todayInMadrid()}
      initial={dailyFormValues(record, driver)}
      trucks={truckOptions(trucks, record)}
      config={config.values}
      divisor={dayDivisor(monthOf(fecha), config.values)}
      synced={record?.syncedAt != null}
      overridden={record?.manuallyOverridden ?? []}
      pendingReasons={record?.pendingReasons ?? null}
      status={record?.status ?? null}
      readOnly={closed || !can(user, { dailyRecord: ["update"] })}
      closed={closed}
      photosEnabled={getStorage() !== null}
      selfReported={isSelfReported(record, driver.user?.id)}
    />
  );
}
