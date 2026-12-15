import { NextResponse, type NextRequest } from "next/server";
import { accountState, COMPLETENESS_COLUMNS } from "@/lib/auth/account-state";
import { doorMode, isSessionMode } from "@/lib/auth/mode";
import { readLastMode, writeMode } from "@/lib/auth/mode-cookie";
import { DEFAULT_LANDING, safeNext } from "@/lib/auth/safe-next";
import { TEMP_PASSWORD_KEY } from "@/lib/auth/temp-password";
import { createClient } from "@/lib/db/server";

/**
 * مسار استدعاء المصادقة — يبدّل الرمز المؤقّت (`?code=`) بجلسة.
 * يمرّ به الدخول بـ Google. وروابط الاسترجاع والدعوة تحمل جلستها بعد `#` فلا
 * تصل الخادم، فوجهتها `/auth/link` (`lib/auth/link-fragment.ts`).
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const code = request.nextUrl.searchParams.get("code");
  const next = safeNext(request.nextUrl.searchParams.get("next"));

  const target = request.nextUrl.clone();
  target.search = "";
  // الوجهة تبقى مع الخطأ — فمن أعاد المحاولة عاد إلى حيث كان (رحلة التسجيل ت٣).
  const keepNext = () => {
    if (next !== DEFAULT_LANDING) target.searchParams.set("next", next);
  };

  if (!code) {
    target.pathname = "/sign-in";
    // حين يرفض Supabase الدخول (مزوّدٌ خارجي، أو خطأ في إنشاء الحساب) يعيده بلا
    // رمز ومعه `error_code`. يُمرَّر الرمز وحده — حروفاً لاتينية لا نصّاً حرّاً —
    // فتعرف الشاشة أنه رفضٌ من الدخول لا رابطٌ تالف، ويُعرف السبب عند التشخيص.
    const reason = (request.nextUrl.searchParams.get("error_code") ??
      request.nextUrl.searchParams.get("error") ??
      "")
      .replace(/[^a-z0-9_]/gi, "")
      .slice(0, 40);
    if (reason) {
      console.error("auth callback rejected:", reason, request.nextUrl.searchParams.get("error_description"));
      target.searchParams.set("error", "provider-failed");
      target.searchParams.set("reason", reason);
    } else {
      target.searchParams.set("error", "invalid-link");
    }
    keepNext();
    return NextResponse.redirect(target);
  }

  const db = await createClient();
  const { error } = await db.auth.exchangeCodeForSession(code);

  // الباب الذي بدأ الدخول يكتب وضع الجلسة (`adr/0032`) — وبوابة المشاركين آخرَ وضعٍ كان فيه (`adr/0072`).
  const mode = request.nextUrl.searchParams.get("mode");
  if (!error && isSessionMode(mode)) await writeMode(doorMode(mode, await readLastMode()));

  if (error) {
    target.pathname = "/sign-in";
    target.searchParams.set("error", "expired-link");
    keepNext();
    return NextResponse.redirect(target);
  }

  // من لا ملف له أو ملفه ناقص يُستكمل قبل وجهته (`adr/0025`) — بالقاعدة نفسها التي تحكم بها الجلسة.
  const { data: auth } = await db.auth.getUser();
  // كلمةٌ مؤقتة قائمة: يعيّن كلمته قبل وجهته (`adr/0060`) — ودخوله بـ Google يُثبته فلا أجل عليه.
  if ((auth.user?.app_metadata?.[TEMP_PASSWORD_KEY] ?? null) !== null) {
    const change = new URL("/change-password", request.nextUrl.origin);
    change.searchParams.set("next", next);
    return NextResponse.redirect(change);
  }
  if (auth.user) {
    const { data: profile } = await db
      .from("profiles")
      .select(COMPLETENESS_COLUMNS)
      .eq("user_id", auth.user.id)
      .maybeSingle();
    if (accountState(profile) === "incomplete") {
      const complete = new URL("/complete-profile", request.nextUrl.origin);
      complete.searchParams.set("next", next);
      return NextResponse.redirect(complete);
    }
  }

  // الوجهة تمرّ بالقاعدة نفسها التي يمرّ بها الدخول — لا نسخة ثانية منها هنا.
  return NextResponse.redirect(new URL(next, request.nextUrl.origin));
}
