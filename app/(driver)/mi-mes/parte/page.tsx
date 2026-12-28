import { redirect } from "next/navigation";
import { todayInMadrid } from "@/lib/dates";

/** /mi-mes/parte → el parte de hoy. */
export default function MyTodayReportPage() {
  redirect(`/mi-mes/parte/${todayInMadrid()}`);
}
