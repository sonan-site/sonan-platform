import { notFound } from "next/navigation";
import { ErrorState } from "@/components/shared/states";
import { loadRoster } from "@/lib/bookings/roster";
import { createClient } from "@/lib/db/server";
import { nowIso } from "@/lib/format";
import { authorizeRequest } from "@/lib/permissions/server";
import { RosterView } from "./roster-view";

/** كشف الموعد (adr/0065 · adr/0066): الدور والمنفّذ والمقدار والنتيجة، والمسمّعون، والطباعة والتصدير. */
export default async function SlotRoster({ params }: { params: Promise<{ id: string; slotId: string }> }) {
  const { id, slotId } = await params;

  const authz = await authorizeRequest({ permission: "participants.read", programId: id, resourceProgramId: id });
  if (!authz.ok) return <ErrorState title="غير مصرَّح" body={authz.message} />;
  const canCancel = (
    await authorizeRequest({ permission: "programs.write", programId: id, resourceProgramId: id })
  ).ok;

  const db = await createClient();
  const [roster, recitersResult, candidatesResult] = await Promise.all([
    loadRoster(db, id, slotId),
    db.rpc("fn_booking_slot_reciters", { p_program_id: id }),
    canCancel ? db.rpc("fn_booking_reciter_candidates", { p_program_id: id }) : Promise.resolve({ data: [], error: null }),
  ]);
  if (roster === "error" || recitersResult.error || candidatesResult.error) {
    return <ErrorState body="تعذّر جلب كشف الموعد." />;
  }
  if (!roster) notFound();

  // المسمّعون (adr/0066): رقم المنفّذ ← اسم من عُيّن فيه.
  const reciters = (recitersResult.data ?? [])
    .filter((r) => r.slot_id === slotId)
    .map((r) => ({ executorNo: r.executor_no, userId: r.user_id, name: r.full_name }));
  const candidates = (candidatesResult.data ?? []).map((c) => ({ userId: c.user_id, name: c.full_name }));

  return (
    <RosterView
      programId={id}
      roster={roster}
      canCancel={canCancel}
      issuedAt={nowIso()}
      reciters={reciters}
      candidates={candidates}
    />
  );
}
