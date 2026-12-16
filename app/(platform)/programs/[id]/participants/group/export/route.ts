import { createClient } from "@/lib/db/server";
import { formatDateFull, now } from "@/lib/format";
import { loadGroupRoster, parseGroupFilter } from "@/lib/group-link/load";
import { filterRoster, rosterCsv } from "@/lib/group-link/roster";
import { authorizeRequest } from "@/lib/permissions/server";
import { z } from "@/lib/validation/z";

/** تصدير قائمة فرز المجموعة (adr/0071) — بالتصفية نفسها، بجلسة المستخدم، والدالة تحرس قراءة المشاركين. */
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new Response("غير موجود", { status: 404 });
  const authz = await authorizeRequest({ permission: "participants.read", programId: id, resourceProgramId: id });
  if (!authz.ok) return new Response("غير مصرَّح", { status: 403 });

  const db = await createClient();
  const all = await loadGroupRoster(db, id);
  if (all === "error") return new Response("تعذّر التصدير", { status: 500 });

  const clock = now().getTime();
  const filter = parseGroupFilter(Object.fromEntries(new URL(req.url).searchParams));
  const csv = rosterCsv(filterRoster(all, filter, clock), clock, formatDateFull);
  const name = `مجموعة-البرنامج-${filter.state}.csv`;
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="group.csv"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "cache-control": "no-store",
    },
  });
}
