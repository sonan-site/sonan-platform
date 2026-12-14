import { z } from "@/lib/validation/z";

/**
 * رابط مجموعة البرنامج (adr/0071): رابط دعوة واتساب واسمٌ وصورةٌ اختيارية.
 * القاعدة تفرض الشكل نفسه بقيودها — وهذا فحصها في الواجهة قبل النداء لا بدلاً منه.
 */

export const GROUP_MEDIA_BUCKET = "program-media";
/** بعد «لا» أو «إخفاء» — يطابق `interval '3 days'` في `fn_group_answer`. */
export const GROUP_REMIND_DAYS = 3;
/** «غير متفاعل»: لم يفتح المنصة آخر ٧ أيام (قرار الراعي على س١). */
export const INACTIVE_DAYS = 7;

const LINK = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{10,40}$/;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

export function isGroupLink(value: string): boolean {
  return LINK.test(value);
}

export function groupImagePath(programId: string, fileId: string): string {
  return `${programId}/group/${fileId}.jpg`.toLowerCase();
}

export function isGroupImagePath(path: string, programId: string): boolean {
  return new RegExp(`^${programId.toLowerCase()}/group/${UUID}\\.jpg$`).test(path);
}

/** عنوان الصورة العام — الحاوية عامة، فلا توقيع. */
export function groupImageUrl(supabaseUrl: string, path: string): string {
  return `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/${GROUP_MEDIA_BUCKET}/${path}`;
}

/** نموذج الإدارة: الرابط الفارغ يفرّغ، وغيره يلزمه اسم. */
export const groupLinkSchema = z
  .object({
    programId: z.uuid(),
    link: z.string().trim().max(200),
    name: z.string().trim().max(60, "الاسم حتى 60 حرفاً"),
    imagePath: z.string().trim().max(200),
  })
  .superRefine((v, ctx) => {
    if (v.link === "") return;
    if (!isGroupLink(v.link)) {
      ctx.addIssue({ code: "custom", path: ["link"], message: "انسخ رابط الدعوة من الواتساب كما هو: https://chat.whatsapp.com/…" });
    }
    if (v.name === "") ctx.addIssue({ code: "custom", path: ["name"], message: "اكتب اسم المجموعة كما يراه المشارك" });
    if (v.imagePath !== "" && !isGroupImagePath(v.imagePath, v.programId)) {
      ctx.addIssue({ code: "custom", path: ["imagePath"], message: "مسار الصورة غير صالح. ارفعها من جديد." });
    }
  });

export const groupAnswerSchema = z.object({
  participantId: z.uuid(),
  answer: z.enum(["yes", "no", "later"]),
});
export type GroupAnswer = z.infer<typeof groupAnswerSchema>["answer"];

/** ما تعرضه البطاقة: مشاركةٌ واحدة في المرة. */
export type GroupNudge = {
  participantId: string;
  name: string;
  imageUrl: string | null;
  /** ضغط من قبل: فيُسأل «هل دخلت؟». */
  clicked: boolean;
};
