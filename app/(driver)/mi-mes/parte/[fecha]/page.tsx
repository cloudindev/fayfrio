import { AlertTriangle, CalendarOff } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/app/empty-state";
import { DailyReportForm } from "@/components/daily/daily-report-form";
import { dailyFormValues, truckOptions } from "@/components/daily/form-values";
import { can } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { currentMonth, todayInMadrid } from "@/lib/dates";
import { addMonths, dayDivisor, isValidIsoDate, monthOf } from "@/lib/kpi-engine/calendar";
import { editableByDriver, getDailyReport, isSelfReported } from "@/lib/server/daily";
import { getConfigForMonth } from "@/lib/server/kpi-config";
import { getFeatureFlags } from "@/lib/server/settings";
import { getStorage } from "@/lib/storage";

export const metadata: Metadata = { title: "Mi parte" };

/** Meses hacia atrás que puede abrir el chofer (igual que en «Mi mes»). */
const HISTORY = 12;

export default async function MyDailyReportPage({
  params,
}: {
  params: Promise<{ fecha: string }>;
}) {
  const user = await requireUser();
  const { fecha } = await params;
  const today = todayInMadrid();
  if (!isValidIsoDate(fecha) || fecha > today) notFound();
  if (monthOf(fecha) < addMonths(currentMonth(), -HISTORY)) notFound();

  const flags = await getFeatureFlags();
  if (!flags.driverPortalEnabled || !flags.driverSelfReportEnabled) {
    return (
      <EmptyState
        icon={CalendarOff}
        title="Todavía no disponible"
        description="FayFrio aún no ha activado que los choferes rellenen su parte."
      />
    );
  }
  if (!user.driverId) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Cuenta sin chofer vinculado"
        description="Pide a la oficina que vincule tu usuario con tu ficha de chofer."
      />
    );
  }

  // El chofer SIEMPRE se toma de la sesión, nunca de la URL.
  const [{ driver, record, trucks, closed }, config] = await Promise.all([
    getDailyReport(user.driverId, fecha),
    getConfigForMonth(monthOf(fecha)),
  ]);
  if (!driver) notFound();

  const editable = editableByDriver(record, user.id);
  return (
    <DailyReportForm
      key={`${fecha}-${record?.updatedAt.getTime() ?? 0}`}
      mode="driver"
      driver={{ id: driver.id, name: driver.name }}
      date={fecha}
      today={today}
      initial={dailyFormValues(record, driver)}
      trucks={truckOptions(trucks, record)}
      config={config.values}
      divisor={dayDivisor(monthOf(fecha), config.values)}
      synced={record?.syncedAt != null}
      overridden={record?.manuallyOverridden ?? []}
      pendingReasons={record?.pendingReasons ?? null}
      status={record?.status ?? null}
      readOnly={closed || !editable || !can(user, { ownData: ["update"] })}
      closed={closed}
      photosEnabled={getStorage() !== null}
      selfReported={isSelfReported(record, user.id)}
      lockedNotice={
        editable
          ? null
          : "La oficina ya ha revisado este parte. Si ves algún error, habla con el jefe de tráfico."
      }
    />
  );
}
