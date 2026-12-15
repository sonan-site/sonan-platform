import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PageHead } from "@/components/shared/steps";
import { NoParticipation } from "@/components/shared/no-participation";
import { ErrorState } from "@/components/shared/states";
import { soleWorkScreen, visibleNavigation } from "@/config/navigation";
import { MODE_COOKIE, resolveMode } from "@/lib/auth/mode";
import { getSession } from "@/lib/auth/session";
import { dashboardCounts, staffAttention } from "@/lib/dashboard/server";
import { currentViewer } from "@/lib/permissions/granted";
import { StaffView } from "./staff-view";

/**
 * اللوحة **تتبع وضع الجلسة** كما تتبعه القائمة الجانبية: من دخل من بوابة
 * الإدارة يجد ما ينتظر قراره، ومن دخل من بوابة المشاركين يجد واجبه.
 *
 * وكانت صفحة توجيهٍ تخلط الاثنين: بطاقةُ واجبٍ يوميّ فوق بطاقة «البرامج»،
 * فمن يُدير في ساعة عمله يجد واجبه الشخصي في شاشة عمله.
 */
export default async function DashboardPage() {
  const session = await getSession();
  if (session.status !== "active") {
    return <ErrorState title="غير مصرَّح" body="سجّل الدخول لترى ما يخصّك." />;
  }

  const viewer = await currentViewer();
  const mode = resolveMode((await cookies()).get(MODE_COOKIE)?.value, viewer.granted.size > 0, viewer.isParticipant);

  // الطالب بابه «رحلتي»، وبطاقاتها تحمل ما كانت تحمله لوحته (ملاحظات الجوال ب١). ومن لا مشاركة
  // له يُقال له ذلك هنا بلا تحويل — فـ«رحلتي» لا تعيده إلى هنا فيدور (المراجعة ح١).
  if (mode === "participant") {
    if (session.isParticipant) redirect("/journey");
    return <NoParticipation />;
  }

  // صاحب الشاشة الواحدة يدخلها مباشرة (`adr/0072`): المسمّع إلى «التسميع» والمحكّم إلى «التحكيم» —
  // لا لوحةٌ لا تعنيه يبحث فيها عن مدخله.
  const only = soleWorkScreen(viewer);
  if (only) redirect(only);

  const [attention, counts] = await Promise.all([staffAttention(), dashboardCounts()]);

  /**
   * المداخل من مصدر التنقّل الواحد لا من قائمة مكتوبة هنا: مدخلٌ يُضاف أو
   * يُعاد تسميته هناك يظهر هنا بلا مسّ. ولوحة المتابعة نفسها تُستثنى —
   * وكذلك ما موضعه رأس الصفحة.
   */
  const entries = visibleNavigation({ ...viewer, mode: "staff" }).filter(
    (item) => item.key !== "dashboard" && !item.headerOnly,
  );

  return (
    <>
      <PageHead
        crumbs={[]}
        title="لوحة المتابعة"
        lede="ما ينتظر قرارك أو إصلاحك اليوم، ثم أبواب عملك."
      />
      <StaffView attention={attention} entries={entries} counts={counts} />
    </>
  );
}
