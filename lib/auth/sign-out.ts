"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MODE_COOKIE, resolveMode } from "@/lib/auth/mode";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";

/**
 * الخروج يعيد صاحبه إلى **بابه**: الإدارة إلى بوابتها، والمشارك إلى بوابته — بالوضع المعمول به
 * لا بالكوكي وحده (`adr/0072`)، فالطالب على جهازٍ تركه إداريّ لا يُردّ إلى بوابة الإدارة.
 * و«آخر وضع» يبقى بعد الخروج، فيُفتح لصاحبه حيث كان.
 */
export async function signOut(): Promise<void> {
  const jar = await cookies();
  const session = await getSession();
  const mode =
    session.status === "active"
      ? resolveMode(jar.get(MODE_COOKIE)?.value, session.permissions.size > 0, session.isParticipant)
      : jar.get(MODE_COOKIE)?.value;
  const gate = mode === "staff" ? "/admin" : "/sign-in";

  const db = await createClient();
  // إشعارات الجهاز تبقى بعد الخروج حتى «أوقفها» — وليّ أمرٍ يتنقّل بين حسابات أبنائه (adr/0064 · ت١).
  await db.auth.signOut();
  jar.delete(MODE_COOKIE);

  redirect(gate);
}

/**
 * «لست أنت؟ خروج» في صفحات المسابقة (قرار الراعي ٢٧ أكتوبر): يُنهي الجلسة ويعيد إلى الواجهة، فيدخل
 * بحسابٍ آخر أو ينشئه — وليّ أمرٍ يسجّل أبناءه، أو جوالٌ مشترك.
 */
export async function signOutToCampaign(): Promise<void> {
  const jar = await cookies();
  const db = await createClient();
  await db.auth.signOut();
  jar.delete(MODE_COOKIE);
  redirect("/");
}
