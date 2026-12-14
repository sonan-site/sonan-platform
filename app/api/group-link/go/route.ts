import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { isGroupLink } from "@/lib/group-link/group-link";
import { z } from "@/lib/validation/z";

/**
 * «ادخل المجموعة» (adr/0071): تُرصد الضغطة ثم يُحوَّل المشارك إلى رابط الدعوة.
 * الرابط من القاعدة لا من الطلب، ويُفحص بشكله قبل التحويل — فلا يصير المسار محوِّلاً مفتوحاً.
 * وتعذّر الرصد أو غياب الرابط يعيده إلى «رحلتي».
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const back = Response.redirect(new URL("/journey", url.origin), 303);
  const participant = z.uuid().safeParse(url.searchParams.get("p"));
  if (!participant.success) return back;

  const session = await getSession();
  if (session.status !== "active" || !session.isParticipant) return back;

  const db = await createClient();
  const { data, error } = await db.rpc("fn_group_click", { p_participant_id: participant.data });
  if (error || typeof data !== "string" || !isGroupLink(data)) return back;
  return new Response(null, { status: 302, headers: { location: data, "cache-control": "no-store" } });
}
