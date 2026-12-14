import { redirect } from "next/navigation";
import { currentMonth } from "@/lib/dates";

export default async function DriverIndex({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/choferes/${encodeURIComponent(id)}/${currentMonth()}`);
}
