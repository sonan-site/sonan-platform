import { createClient } from "@/lib/db/server";
import { loadRoster } from "@/lib/bookings/roster";
import { rosterCsv } from "@/lib/bookings/roster-csv";
import { toDateInput } from "@/lib/format";
import { authorizeRequest } from "@/lib/permissions/server";
import { z } from "@/lib/validation/z";

/** تصدير كشف الموعد (adr/0065) — بجلسة المستخدم، والدالة تحرس قراءة المشاركين. */
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; slotId: string }> }) {
  const { id, slotId } = await params;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(slotId).success) {
    return new Response("غير موجود", { status: 404 });
  }
  const authz = await authorizeRequest({ permission: "participants.read", programId: id, resourceProgramId: id });
  if (!authz.ok) return new Response("غير مصرَّح", { status: 403 });

  const db = await createClient();
  const roster = await loadRoster(db, id, slotId);
  if (roster === "error") return new Response("تعذّر التصدير", { status: 500 });
  if (!roster) return new Response("غير موجود", { status: 404 });

  const name = `كشف-${roster.type.name}-${toDateInput(roster.slot.startsAt)}.csv`;
  return new Response(rosterCsv(roster.lines, roster.type.rangeEnabled), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="roster.csv"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "cache-control": "no-store",
    },
  });
}
