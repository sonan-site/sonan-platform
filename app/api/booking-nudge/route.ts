import { getSession } from "@/lib/auth/session";
import { pickNudges } from "@/lib/bookings/nudge";
import { createClient } from "@/lib/db/server";
import { now } from "@/lib/format";
import { z } from "@/lib/validation/z";

/**
 * بطاقة «مواعيد مفتوحة للحجز» (adr/0068): تسألها البطاقة بعد رسم الصفحة — مسار GET لا إجراء خادم،
 * فلا يقف في طابور الموجِّه أمام تنقّل الطالب ولا يُبطئ فتح صفحة.
 *
 * لا مُدخَل: مشاركاته الحيّة من الجلسة، وما يقدر على حجزه في كلٍّ منها (`fn_my_bookable` — صاحبها وحده).
 * وتعذّرها قائمةٌ فارغة لا خطأ: هي تذكيرٌ لا شاشة.
 */
export const dynamic = "force-dynamic";

const none = () => Response.json({ nudges: [] }, { headers: { "cache-control": "no-store" } });

export async function GET(): Promise<Response> {
  const session = await getSession();
  if (session.status !== "active" || !session.isParticipant) return none();

  const db = await createClient();
  const { data: mine } = await db
    .from("participants")
    .select("id")
    .eq("user_id", session.userId)
    .is("deleted_at", null);
  const ids = z.array(z.object({ id: z.uuid() })).safeParse(mine);
  if (!ids.success || ids.data.length === 0) return none();

  const participations = await Promise.all(
    ids.data.map(async ({ id }) => {
      const { data } = await db.rpc("fn_my_bookable", { p_participant_id: id });
      return { participantId: id, rows: data ?? [] };
    }),
  );
  return Response.json(
    { nudges: pickNudges(participations, now().getTime()) },
    { headers: { "cache-control": "no-store" } },
  );
}
