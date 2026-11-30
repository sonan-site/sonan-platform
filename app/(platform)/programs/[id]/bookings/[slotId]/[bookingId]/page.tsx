import Link from "next/link";
import { notFound } from "next/navigation";
import { ErrorState } from "@/components/shared/states";
import { Muted, TabHead } from "@/components/shared/steps";
import { loadBookingSheet } from "@/lib/bookings/duties";
import { loadRoster } from "@/lib/bookings/roster";
import { createClient } from "@/lib/db/server";
import { authorizeRequest } from "@/lib/permissions/server";
import { z } from "@/lib/validation/z";
import { AdminRecital } from "./admin-recital";

/** رصد طالبٍ في الموعد للإدارة (adr/0066): الواجبات وما رُصد منها، والتصحيح بسببٍ من يوم الموعد فما بعده. */
export default async function BookingRecital({
  params,
}: {
  params: Promise<{ id: string; slotId: string; bookingId: string }>;
}) {
  const { id, slotId, bookingId } = await params;
  if (!z.uuid().safeParse(slotId).success || !z.uuid().safeParse(bookingId).success) notFound();

  const authz = await authorizeRequest({ permission: "participants.read", programId: id, resourceProgramId: id });
  if (!authz.ok) return <ErrorState title="غير مصرَّح" body={authz.message} />;
  const canWrite = (await authorizeRequest({ permission: "programs.write", programId: id, resourceProgramId: id })).ok;

  const db = await createClient();
  const [roster, sheet] = await Promise.all([loadRoster(db, id, slotId), loadBookingSheet(db, slotId, bookingId)]);
  if (roster === "error") return <ErrorState body="تعذّر جلب الموعد." />;
  if (!roster || !roster.type.recitalEnabled) notFound();
  const line = roster.lines.find((l) => l.bookingId === bookingId);
  if (!line || !sheet) notFound();

  return (
    <>
      <p>
        <Link href={`/programs/${id}/bookings/${slotId}`}>كشف الموعد</Link>
      </p>
      <TabHead
        title={`رصد ${line.name}`}
        lede={`${line.track} · ${line.registrationNo}${line.range ? ` · المخطط: ${line.range}` : ""}. الآن: ${line.resultText}.`}
      />
      {!roster.recitalOpen ? <Muted>يُفتح الرصد يوم الموعد.</Muted> : null}
      {sheet.duties.length === 0 ? (
        <Muted>لا خطة لهذا الطالب الآن، فلا واجبات تُرصد.</Muted>
      ) : (
        <AdminRecital
          programId={id}
          slotId={slotId}
          bookingId={bookingId}
          duties={sheet.duties}
          records={sheet.records}
          canWrite={canWrite && roster.recitalOpen}
        />
      )}
    </>
  );
}
