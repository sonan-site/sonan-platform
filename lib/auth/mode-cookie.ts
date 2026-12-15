import { cookies } from "next/headers";
import { LAST_MODE_COOKIE, MODE_COOKIE, type SessionMode } from "@/lib/auth/mode";

/**
 * يكتب وضع الجلسة (`adr/0032`) — بخياراتٍ واحدة لكل باب يكتبه: الدخول، والتبديل،
 * والتسجيل في برنامج. للخادم وحده (أفعالٌ ومسارات).
 *
 * ويكتب معه **آخر وضع** (`adr/0072`): يبقى بعد الخروج، فيُفتح لمن يجمع الصفتين حيث كان.
 */
export async function writeMode(mode: SessionMode): Promise<void> {
  const jar = await cookies();
  const options = { httpOnly: true, sameSite: "lax", path: "/" } as const;
  jar.set(MODE_COOKIE, mode, { ...options, maxAge: 60 * 60 * 24 * 30 });
  jar.set(LAST_MODE_COOKIE, mode, { ...options, maxAge: 60 * 60 * 24 * 365 });
}

/** آخر وضعٍ على هذا الجهاز — لباب الدخول وحده. */
export async function readLastMode(): Promise<string | undefined> {
  return (await cookies()).get(LAST_MODE_COOKIE)?.value;
}
