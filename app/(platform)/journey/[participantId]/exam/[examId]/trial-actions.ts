"use server";

import { z } from "@/lib/validation/z";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { parseTrialState, type TrialState } from "@/lib/exams/trial";

/**
 * أفعال الاختبار التجريبي (`adr/0073`). **الحكم كلّه في دوالّ القاعدة:** الملكية والبوّابة والمحاولات
 * والإغلاق وصحة المعايير والفتح. والفعل هنا ناقلٌ يتحقّق من شكل المدخل وحده.
 */

type Result = { state?: TrialState; attemptId?: string; error?: string; late?: boolean };

const ARABIC = /[؀-ۿ]/;
/**
 * رسالة القاعدة العربية تُعرض كما هي. وغيرها يُعرض بعد الرسالة العامة نصُّه التقني مختصراً ويُسجَّل،
 * لأن إخفاءه منع تشخيص «تعذّر بدء المحاولة» على الحي (١٦ ديسمبر ٢٠٢٦).
 */
const message = (error: { message: string; code?: string } | null, fallback: string) => {
  if (error && ARABIC.test(error.message)) return error.message;
  const detail = error ? `${error.code ?? "—"}: ${error.message}`.slice(0, 200) : "لا ردّ من القاعدة";
  console.error("[trial]", fallback, detail);
  return `${fallback} (${detail})`;
};

async function signedIn(): Promise<boolean> {
  return (await getSession()).status === "active";
}

function read(data: unknown): Result {
  try {
    return { state: parseTrialState(data) };
  } catch {
    return { error: "تعذّرت قراءة الاختبار — أعد تحميل الصفحة." };
  }
}

export async function startTrial(examId: string): Promise<Result> {
  if (!z.uuid().safeParse(examId).success) return { error: "اختبار غير معروف." };
  if (!(await signedIn())) return { error: "سجّل الدخول أولاً." };
  const db = await createClient();
  const { data, error } = await db.rpc("fn_start_attempt", { p_exam_id: examId });
  if (error || !data) return { error: message(error, "تعذّر بدء المحاولة.") };
  const state = await db.rpc("fn_trial_state", { p_attempt_id: data });
  if (state.error) return { error: message(state.error, "تعذّر جلب الاختبار.") };
  return { attemptId: data, ...read(state.data) };
}

/** آخر سؤالٍ عُرض، للعودة إليه. لا يرجع الورقة. */
export async function visitTrialQuestion(attemptId: string, index: number): Promise<void> {
  if (!z.uuid().safeParse(attemptId).success || !z.number().int().min(1).max(500).safeParse(index).success) return;
  if (!(await signedIn())) return;
  const db = await createClient();
  await db.rpc("fn_trial_state", { p_attempt_id: attemptId, p_index: index });
}

const markInput = z.object({
  attemptId: z.uuid(),
  questionId: z.uuid(),
  criterionIds: z.array(z.uuid()).max(200).nullable(),
  opened: z.array(z.number().int().min(1).max(60)).max(60),
});

/** تعليم سؤال: المعايير بتكرارها، وفارغها «بلا خطأ»، وفارغ القيمة يمحو التعليم. */
export async function markTrialQuestion(
  attemptId: string,
  questionId: string,
  criterionIds: string[] | null,
  opened: number[],
): Promise<Result> {
  if (!markInput.safeParse({ attemptId, questionId, criterionIds, opened }).success) return { error: "تعليمٌ غير صالح." };
  if (!(await signedIn())) return { error: "سجّل الدخول أولاً." };
  const db = await createClient();
  const { data, error } = await db.rpc("fn_trial_mark", {
    p_attempt_id: attemptId,
    p_question_id: questionId,
    p_criterion_ids: criterionIds as string[],
    p_opened: opened,
  });
  if (error) return { error: message(error, "تعذّر حفظ التعليم.") };
  const late = (data as { late?: boolean } | null)?.late === true;
  return late ? { late: true, error: "أُغلقت نافذة الاختبار — أُنهيت المحاولة بما فيها." } : {};
}

export async function finishTrial(attemptId: string): Promise<Result> {
  if (!z.uuid().safeParse(attemptId).success) return { error: "محاولة غير معروفة." };
  if (!(await signedIn())) return { error: "سجّل الدخول أولاً." };
  const db = await createClient();
  const { data, error } = await db.rpc("fn_trial_finish", { p_attempt_id: attemptId });
  if (error) return { error: message(error, "تعذّر إنهاء المحاولة.") };
  return read(data);
}
