import { fieldLabelsFromCsv } from "@/lib/accounts/field-changes";
import { formatDateBoth } from "@/lib/format";
import { z } from "@/lib/validation/z";

/**
 * «تنبيهاتي» (adr/0055) — نصّ إشعار الحدث ورابطه، في موضعٍ واحد. القاعدة تحمل النوع والقرار واسم
 * المسار (`fn_my_notifications`)، ولا تحمل نتيجةً — فالنتيجة تُقرأ في «رحلتي» من مصدرها.
 */

export const NOTIFICATION_KINDS = [
  "track_change_decided",
  "results_published",
  "profile_corrected",
  "bookings_opened",
  "trial_opened",
  "trial_reminder",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const isNotificationKind = (v: unknown): v is NotificationKind =>
  typeof v === "string" && (NOTIFICATION_KINDS as readonly string[]).includes(v);

export type MyNotification = {
  id: string;
  kind: NotificationKind;
  participantId: string | null;
  programName: string | null;
  trackName: string | null;
  decision: string | null;
  /** أسماء الحقول التي عدّلتها الإدارة (`profile_corrected`) — بلا قيمها، كما في `body`. */
  fields: string | null;
  /** كما جاء من القاعدة بدقّتها — حدّ الوسم (`fn_mark_notifications_seen`). */
  createdAt: string;
  /** لم يُقرأ قبل هذه الزيارة. */
  unread: boolean;
};

const track = (name: string | null, fallback: string) => (name ? `مسار «${name}»` : fallback);

/** نصّ الإشعار ووجهته — رحلته في البرنامج الذي يخصّه، ولا وجهة لمشاركةٍ حُذفت. */
export function notificationMessage(n: MyNotification): { text: string; href: string | null } {
  const href = n.participantId ? `/journey/${n.participantId}` : null;
  switch (n.kind) {
    case "track_change_decided": {
      const to = track(n.trackName, "المسار المطلوب");
      return { text: n.decision === "approved" ? `قُبل طلب انتقالك إلى ${to}` : `لم يُقبل طلب انتقالك إلى ${to}`, href };
    }
    case "results_published":
      return { text: `نُشرت نتائج ${track(n.trackName, "مسارك")} — اطّلع على نتيجتك`, href };
    // تعديل الإدارة لبياناته (adr/0059): أسماء الحقول بلا قيمها، ووجهته «حسابي» حيث يراها.
    case "profile_corrected": {
      const labels = fieldLabelsFromCsv(n.fields);
      return { text: labels.length ? `عدّلت الإدارة بياناتك: ${labels.join("، ")}` : "عدّلت الإدارة بياناتك", href: "/account" };
    }
    // فتح نوع حجز (adr/0068): اسم النوع في `fields` (حقل `body`)، ووجهته صفحة مواعيده.
    case "bookings_opened": {
      const name = n.fields?.trim() || "المواعيد";
      return {
        text: `${name} مفتوحة للحجز — احجز موعدك`,
        href: n.participantId ? `/journey/${n.participantId}/bookings` : null,
      };
    }
    // إعلان التجريبي (adr/0073): اسم الاختبار في `fields` (حقل `body`)، ووجهته رحلته حيث بطاقته.
    case "trial_opened": {
      const name = n.fields?.trim() || "الاختبار التجريبي";
      return { text: `${name} مفتوح — جرّب الاختبار النهائي قبل موعده`, href };
    }
    // تذكير التجريبي (adr/0082): نصّه المعتمد، وموعد إغلاقه في `fields` (حقل `body`)، ووجهته رحلته حيث بطاقته.
    case "trial_reminder": {
      const until = n.fields && !Number.isNaN(Date.parse(n.fields)) ? ` يبقى متاحاً حتى ${formatDateBoth(n.fields)}.` : "";
      return {
        text:
          "جرّب الاختبار النهائي قبل موعده — أتممت عشرة أيام من خطتك أو أكثر، وصار بإمكانك تجربة الاختبار التجريبي: " +
          `أسئلة مما حفظته، ويختبرك فيها من تختاره على جوالك، ولك ثلاث محاولات.${until}`,
        href,
      };
    }
  }
}

/** حدّ الوسم: طابعٌ زمنيٌّ صالح كما أرسلته القاعدة — لا يُعاد بناؤه فتسقط أجزاء الثانية. */
export const isTimestamp = (v: unknown): v is string =>
  typeof v === "string" && v.length <= 40 && !Number.isNaN(Date.parse(v));

export const markSeenSchema = z.object({ until: z.string().refine(isTimestamp) });
