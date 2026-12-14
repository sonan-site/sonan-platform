import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { groupAnswerSchema, groupImageUrl, type GroupNudge } from "@/lib/group-link/group-link";
import { z } from "@/lib/validation/z";

/**
 * بطاقة المجموعة (adr/0071) — تسألها البطاقة بعد رسم الصفحة كبطاقة المواعيد: مسار GET لا إجراء خادم،
 * فلا يقف في طابور الموجِّه أمام تنقّل الطالب.
 *
 * GET: أول مشاركةٍ لها بطاقةٌ تُعرض الآن (`fn_group_nudge` — وسؤالها يسجّل الظهور).
 * POST: جواب «هل دخلت؟» أو «إخفاء» (`fn_group_answer`). وتعذّر أيٍّ منهما لا يُظهر خطأً: هي تذكيرٌ لا شاشة.
 */
export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" };
const none = () => Response.json({ nudge: null }, { headers: NO_STORE });

const nudgeRows = z.array(
  z.object({ program_id: z.uuid(), name: z.string(), image_path: z.string().nullable(), clicked: z.boolean() }),
);

export async function GET(): Promise<Response> {
  const session = await getSession();
  if (session.status !== "active" || !session.isParticipant) return none();

  const db = await createClient();
  const { data: mine } = await db
    .from("participants")
    .select("id")
    .eq("user_id", session.userId)
    .is("deleted_at", null)
    .order("created_at");
  const ids = z.array(z.object({ id: z.uuid() })).safeParse(mine);
  if (!ids.success) return none();

  for (const { id } of ids.data) {
    const { data, error } = await db.rpc("fn_group_nudge", { p_participant_id: id });
    if (error) continue;
    const rows = nudgeRows.safeParse(data);
    const row = rows.success ? rows.data[0] : undefined;
    if (!row) continue;
    const nudge: GroupNudge = {
      participantId: id,
      name: row.name,
      imageUrl: row.image_path ? groupImageUrl(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", row.image_path) : null,
      clicked: row.clicked,
    };
    return Response.json({ nudge }, { headers: NO_STORE });
  }
  return none();
}

export async function POST(req: Request): Promise<Response> {
  const session = await getSession();
  if (session.status !== "active" || !session.isParticipant) {
    return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  }
  const parsed = groupAnswerSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false }, { status: 400, headers: NO_STORE });

  const db = await createClient();
  const { error } = await db.rpc("fn_group_answer", {
    p_participant_id: parsed.data.participantId,
    p_answer: parsed.data.answer,
  });
  return Response.json({ ok: !error }, { status: error ? 409 : 200, headers: NO_STORE });
}
