import { notFound } from "next/navigation";
import { ErrorState } from "@/components/shared/states";
import { loadRoster } from "@/lib/bookings/roster";
import { createClient } from "@/lib/db/server";
import { nowIso } from "@/lib/format";
import { authorizeRequest } from "@/lib/permissions/server";
import { RosterView } from "./roster-view";

/** كشف الموعد (adr/0065): الدور والمنفّذ والمقدار، وحِمل كل منفّذ، والطباعة والتصدير. */
export default async function SlotRoster({ params }: { params: Promise<{ id: string; slotId: string }> }) {
  const { id, slotId } = await params;

  const authz = await authorizeRequest({ permission: "participants.read", programId: id, resourceProgramId: id });
  if (!authz.ok) return <ErrorState title="غير مصرَّح" body={authz.message} />;
  const canCancel = (
    await authorizeRequest({ permission: "programs.write", programId: id, resourceProgramId: id })
  ).ok;

  const db = await createClient();
  const roster = await loadRoster(db, id, slotId);
  if (roster === "error") return <ErrorState body="تعذّر جلب كشف الموعد." />;
  if (!roster) notFound();

  return <RosterView programId={id} roster={roster} canCancel={canCancel} issuedAt={nowIso()} />;
}
