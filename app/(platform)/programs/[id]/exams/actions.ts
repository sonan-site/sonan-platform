"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/validation/z";
import { EMPTY_FORM_STATE, toFieldErrors, type FormState } from "@/lib/auth/form-state";
import { createClient } from "@/lib/db/server";
import { nowIso, riyadhDayEnd, riyadhDayStart } from "@/lib/format";
import { authorizeRequest } from "@/lib/permissions/server";
import { renumber } from "@/lib/programs/reorder";
import { ANSWER_MAX, OPTION_MAX, type BankRow } from "@/lib/exams/bank-import";
import type { Json } from "@/lib/db/database.types";

/**
 * الاختبارات وبنك الأسئلة (`adr/0048`) — صلاحيتها `exams.manage` بنطاق البرنامج.
 *
 * **الإعدادات كلها تُخصَّص** (قرار الراعي): لا رقم ثابت في الكود، والقيم
 * الافتراضية تُعرض في النموذج وحده. والسؤال يُكتب بخياراته من `fn_save_question`
 * فيُفرض اتساقه في القاعدة، والملف من `fn_import_questions` كلّه أو لا شيء.
 */
async function guard(programId: string): Promise<FormState | null> {
  const authz = await authorizeRequest({
    permission: "exams.manage",
    programId,
    resourceProgramId: programId,
  });
  return authz.ok ? null : { error: authz.message };
}

const ARABIC = /[؀-ۿ]/;

/** رسائل دوالّ البنك مكتوبةٌ بلغة المُعِدّ، فتُعرض كما هي. */
function bankMessage(error: { message: string } | null, fallback: string): string {
  if (error && ARABIC.test(error.message)) return error.message.endsWith(".") ? error.message : `${error.message}.`;
  return fallback;
}

function examsPath(programId: string): void {
  revalidatePath(`/programs/${programId}/exams`);
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const optionalNumber = (schema: z.ZodNumber) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : v), z.coerce.number().pipe(schema).optional());
const optionalDay = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .refine((v) => v === null || DAY.test(v), "اختر اليوم من التقويم");

const examSchema = z
  .object({
    programId: z.uuid(),
    examId: z.uuid().optional(),
    trackId: z.uuid().optional(),
    name: z.string().trim().min(2, "اسم الاختبار مطلوب").max(80, "الاسم لا يزيد عن 80 حرفاً"),
    examType: z.enum(["remote", "oral", "trial"]),
    stage: z.enum(["interim", "final"]),
    passPercentage: z.coerce.number().min(0, "بين 0 و100").max(100, "بين 0 و100"),
    questionCount: z.coerce.number().int().positive("عدد الأسئلة عدد موجب"),
    entryPercentage: optionalNumber(z.number().min(0, "بين 0 و100").max(100, "بين 0 و100")),
    prerequisiteExamId: z.uuid().optional(),
    secondsPerQuestion: optionalNumber(z.number().int().positive("عدد موجب")),
    maxSkips: optionalNumber(z.number().int().min(0, "صفر فأكثر")),
    maxAttempts: optionalNumber(z.number().int().min(1, "من 1 إلى 10").max(10, "من 1 إلى 10")),
    scopeFromPct: optionalNumber(z.number().min(0, "بين 0 و100").max(100, "بين 0 و100")),
    scopeToPct: optionalNumber(z.number().min(0, "بين 0 و100").max(100, "بين 0 و100")),
    opensOn: optionalDay,
    closesOn: optionalDay,
    eligibilityOn: optionalDay,
    judgeCount: optionalNumber(z.number().int().positive("عدد موجب")),
    awardPercentage: optionalNumber(z.number().min(0, "بين 0 و100").max(100, "بين 0 و100")),
    easyPct: optionalNumber(z.number().int("عدد صحيح").min(0, "بين 0 و100").max(100, "بين 0 و100")),
    mediumPct: optionalNumber(z.number().int("عدد صحيح").min(0, "بين 0 و100").max(100, "بين 0 و100")),
    hardPct: optionalNumber(z.number().int("عدد صحيح").min(0, "بين 0 و100").max(100, "بين 0 و100")),
    trackCounts: z.record(z.uuid(), z.coerce.number().int("عدد صحيح").min(1, "من 1 إلى 100").max(100, "من 1 إلى 100")),
  })
  .refine((v) => v.examType !== "oral" || v.stage === "final", { path: ["stage"], message: "الشفهي نهائي دائماً" })
  .refine((v) => v.examType !== "remote" || v.secondsPerQuestion !== undefined, {
    path: ["secondsPerQuestion"],
    message: "زمن السؤال مطلوب للاختبار عن بعد",
  })
  .refine((v) => v.examType === "oral" || v.maxAttempts !== undefined, {
    path: ["maxAttempts"],
    message: "عدد المحاولات مطلوب",
  })
  // التجريبي (adr/0073): في المرحلة الأولى، بلا شرطٍ ولا نسبة دخول — يدخله كل مشارك بما بلغه.
  .refine((v) => v.examType !== "trial" || v.stage === "interim", { path: ["stage"], message: "التجريبي مرحليٌّ دائماً" })
  .refine((v) => v.examType !== "oral" || v.judgeCount !== undefined, {
    path: ["judgeCount"],
    message: "عدد المحكّمين مطلوب للشفهي",
  })
  .refine((v) => v.examType !== "oral" || v.awardPercentage !== undefined, {
    path: ["awardPercentage"],
    message: "نسبة أهلية الجائزة مطلوبة للشفهي",
  })
  .refine((v) => !v.opensOn || !v.closesOn || v.closesOn >= v.opensOn, {
    path: ["closesOn"],
    message: "الإغلاق لا يسبق الفتح",
  })
  // للاختبار عن بعد وحده، ونسبة دخولٍ صفرٌ = بلا شرط فالنهاية ١٠٠٪ (مراجعة ش٣ م٢).
  .refine((v) => v.examType !== "remote" || (v.scopeFromPct ?? 0) < (v.scopeToPct ?? (v.entryPercentage || 100)), {
    path: ["scopeToPct"],
    message: "نهاية النطاق بعد بدايته",
  })
  // توزيع الصعوبة (adr/0069): الثلاث فارغة = بلا توزيع، أو كلها ومجموعها ١٠٠.
  .refine(
    (v) => {
      const set = [v.easyPct, v.mediumPct, v.hardPct].filter((x) => x !== undefined);
      return set.length === 0 || (set.length === 3 && set.reduce((a, b) => a + b, 0) === 100);
    },
    { path: ["hardPct"], message: "املأ النسب الثلاث ومجموعها 100، أو أفرغها كلها" },
  )
  .refine((v) => !v.examId || v.prerequisiteExamId !== v.examId, {
    path: ["prerequisiteExamId"],
    message: "الاختبار لا يشترط نفسه",
  });

/** تعريف اختبار أو تعديل إعداداته — نموذجٌ واحد، و`examId` يفرّق بينهما. */
export async function saveExam(_prev: FormState, form: FormData): Promise<FormState> {
  const text = (key: string) => {
    const v = form.get(key);
    return typeof v === "string" && v !== "" ? v : undefined;
  };
  const parsed = examSchema.safeParse({
    programId: form.get("programId"),
    examId: text("examId"),
    trackId: text("trackId"),
    name: form.get("name"),
    examType: form.get("examType"),
    stage: form.get("stage"),
    passPercentage: form.get("passPercentage"),
    questionCount: form.get("questionCount"),
    entryPercentage: text("entryPercentage"),
    prerequisiteExamId: text("prerequisiteExamId"),
    secondsPerQuestion: text("secondsPerQuestion"),
    maxSkips: text("maxSkips"),
    maxAttempts: text("maxAttempts"),
    scopeFromPct: text("scopeFromPct"),
    scopeToPct: text("scopeToPct"),
    opensOn: String(form.get("opensOn") ?? ""),
    closesOn: String(form.get("closesOn") ?? ""),
    eligibilityOn: String(form.get("eligibilityOn") ?? ""),
    judgeCount: text("judgeCount"),
    awardPercentage: text("awardPercentage"),
    easyPct: text("easyPct"),
    mediumPct: text("mediumPct"),
    hardPct: text("hardPct"),
    // عدد الأسئلة بالمسار (adr/0078): خانةٌ لكل مسار، والفارغة لا تُحفظ.
    trackCounts: Object.fromEntries(
      [...form.entries()].flatMap(([k, val]) =>
        k.startsWith("trackCount:") && typeof val === "string" && val.trim() !== "" ? [[k.slice(11), val.trim()]] : [],
      ),
    ),
  });
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error.issues) };

  const v = parsed.data;
  const denied = await guard(v.programId);
  if (denied) return denied;

  const remote = v.examType === "remote";
  const trial = v.examType === "trial";
  // عن بعد والتجريبي لهما نافذةٌ ومحاولات، والشفهي لجنةٌ ولحظة احتساب.
  const windowed = remote || trial;
  const row = {
    track_id: v.trackId ?? null,
    name: v.name,
    stage: v.stage,
    // التجريبي بلا درجة ولا اجتياز: الصفر حفظٌ للعمود الإلزامي لا نسبةٌ تُعرض.
    pass_percentage: trial ? 0 : v.passPercentage,
    question_count: v.questionCount,
    entry_percentage: trial ? null : (v.entryPercentage ?? null),
    prerequisite_exam_id: trial ? null : (v.prerequisiteExamId ?? null),
    seconds_per_question: remote ? (v.secondsPerQuestion ?? null) : null,
    max_skips: remote ? (v.maxSkips ?? 0) : null,
    max_attempts: windowed ? (v.maxAttempts ?? null) : null,
    scope_from_pct: remote ? (v.scopeFromPct ?? null) : null,
    scope_to_pct: remote ? (v.scopeToPct ?? null) : null,
    opens_at: windowed && v.opensOn ? riyadhDayStart(v.opensOn) : null,
    closes_at: windowed && v.closesOn ? riyadhDayEnd(v.closesOn) : null,
    eligibility_at: !windowed && v.eligibilityOn ? riyadhDayEnd(v.eligibilityOn) : null,
    judge_count: windowed ? null : (v.judgeCount ?? null),
    award_percentage: windowed ? null : (v.awardPercentage ?? null),
    difficulty_easy_pct: v.easyPct ?? null,
    difficulty_medium_pct: v.mediumPct ?? null,
    difficulty_hard_pct: v.hardPct ?? null,
    track_question_counts: v.examType === "oral" ? v.trackCounts : {},
  };

  const db = await createClient();
  if (v.examId) {
    // تعديلٌ رجعي لإعدادٍ مقفل (الهجرة ٠٨٦): بسببٍ يُدقَّق، ثم يكمل الحفظ العادي بلا تغييرٍ مقفل.
    const reason = String(form.get("overrideReason") ?? "").trim();
    if (reason) {
      const difficulty = {
        difficulty_easy_pct: row.difficulty_easy_pct,
        difficulty_medium_pct: row.difficulty_medium_pct,
        difficulty_hard_pct: row.difficulty_hard_pct,
      };
      const locked = trial
        ? { ...difficulty, question_count: row.question_count, track_id: row.track_id }
        : remote
        ? { ...difficulty, pass_percentage: row.pass_percentage, question_count: row.question_count,
            seconds_per_question: row.seconds_per_question, max_skips: row.max_skips, track_id: row.track_id,
            scope_from_pct: row.scope_from_pct, scope_to_pct: row.scope_to_pct, entry_percentage: row.entry_percentage }
        : { ...difficulty, pass_percentage: row.pass_percentage, question_count: row.question_count,
            track_question_counts: row.track_question_counts, judge_count: row.judge_count,
            award_percentage: row.award_percentage, entry_percentage: row.entry_percentage,
            prerequisite_exam_id: row.prerequisite_exam_id, eligibility_at: row.eligibility_at, track_id: row.track_id };
      const { error } = await db.rpc("fn_override_exam_settings", {
        p_exam_id: v.examId,
        p_changes: locked as unknown as Json,
        p_reason: reason,
      });
      if (error) return { error: bankMessage(error, "تعذّر التعديل الرجعي.") };
    }
    // النوع لا يتغيّر بعد التعريف: إعداداته غير إعدادات الآخر، والجلسات والمحاولات تتبعه.
    const { data, error } = await db
      .from("exams")
      .update(row)
      .eq("id", v.examId)
      .eq("program_id", v.programId)
      .eq("exam_type", v.examType)
      .is("deleted_at", null)
      .select("id");
    if (error) return { error: bankMessage(error, "تعذّر حفظ الإعدادات.") };
    if ((data?.length ?? 0) === 0) return { error: "لم تُحفظ الإعدادات — تحقّق من صلاحيتك." };
    examsPath(v.programId);
    return { notice: "حُفظت إعدادات الاختبار." };
  }

  const { error } = await db.from("exams").insert({ ...row, program_id: v.programId, exam_type: v.examType });
  if (error) return { error: "تعذّر تعريف الاختبار." };
  examsPath(v.programId);
  return { notice: "عُرِّف الاختبار." };
}

// ── البنك ──

const questionSchema = z.object({
  track_id: z.uuid().nullable(),
  usage: z.enum(["remote", "oral", "both"]),
  unit_sequence: z.number().int().positive(),
  text: z.string().trim().min(3).max(1000),
  type: z.enum(["single", "multiple", "true_false", "open"]),
  score: z.number().positive().max(1000),
  answer: z.string().max(ANSWER_MAX, `الجواب للمحكّم ${ANSWER_MAX} حرف فأقل.`),
  tf_answer: z.enum(["صح", "خطأ"]).optional(),
  options: z
    .array(z.object({ text: z.string().max(OPTION_MAX, `نص الخيار ${OPTION_MAX} حرف فأقل.`), correct: z.boolean() }))
    .max(6),
  // adr/0069: النمط والأصل اختياريان، والملف يشير إلى الأصل بمعرّفٍ فيه.
  pattern_id: z.uuid().nullable().optional(),
  parent_question_id: z.uuid().nullable().optional(),
  ref: z.string().max(60).optional(),
  parent_ref: z.string().max(60).optional(),
  // adr/0073: مفاتيح الفتح سطرٌ لكل حديث، وأحاديث السؤال لمنع التداخل. غيابهما يُبقي المحفوظ.
  opening_words: z.string().max(ANSWER_MAX).optional(),
  unit_sequences: z.array(z.number().int().positive()).max(60).optional(),
});

/** سؤالٌ بخياراته — جديدٌ أو معدَّل. والقاعدة تفرض الاتساق وتقول الخطأ. */
export async function saveQuestion(
  programId: string,
  questionId: string | null,
  question: BankRow,
): Promise<FormState> {
  const ids = z.object({ programId: z.uuid(), questionId: z.uuid().nullable() }).safeParse({ programId, questionId });
  const parsed = questionSchema.safeParse(question);
  if (!ids.success) return { error: "بيانات السؤال غير مكتملة." };
  if (!parsed.success) return { error: parsed.error.issues.find((i) => /[؀-ۿ]/.test(i.message))?.message ?? "بيانات السؤال غير مكتملة." };
  const denied = await guard(programId);
  if (denied) return denied;

  const db = await createClient();
  const { error } = await db.rpc("fn_save_question", {
    p_program_id: programId,
    p_question_id: questionId as string,
    p_q: parsed.data as unknown as Json,
  });
  if (error) return { error: bankMessage(error, "تعذّر حفظ السؤال.") };
  examsPath(programId);
  return { notice: questionId ? "عُدِّل السؤال." : "أُضيف السؤال." };
}

/** ملف الأسئلة — قرأه المتصفح وفحصه، والقاعدة تعيد الفحص وتكتبه كلّه أو لا شيء. */
export async function importQuestions(programId: string, rows: BankRow[]): Promise<FormState> {
  if (!z.uuid().safeParse(programId).success) return { error: "برنامج غير معروف." };
  const parsed = z.array(questionSchema).min(1).max(2000).safeParse(rows);
  if (!parsed.success) return { error: "الملف غير صالح — أعد قراءته." };
  const denied = await guard(programId);
  if (denied) return denied;

  const db = await createClient();
  const { data, error } = await db.rpc("fn_import_questions", {
    p_program_id: programId,
    p_rows: parsed.data as unknown as Json,
  });
  if (error) return { error: bankMessage(error, "تعذّر الاستيراد — لم يُضف شيء.") };
  examsPath(programId);
  return { notice: `استُورد ${data ?? parsed.data.length} سؤالاً.` };
}

/** أرشفة سؤال — يخرج من السحب ويبقى لما سبق من محاولات. */
export async function archiveQuestion(programId: string, questionId: string): Promise<FormState> {
  if (!z.object({ p: z.uuid(), q: z.uuid() }).safeParse({ p: programId, q: questionId }).success) {
    return { error: "سؤال غير معروف." };
  }
  const denied = await guard(programId);
  if (denied) return denied;

  const db = await createClient();
  const { data, error } = await db
    .from("questions")
    .update({ deleted_at: nowIso() })
    .eq("id", questionId)
    .eq("program_id", programId)
    .is("deleted_at", null)
    .select("id");
  if (error || (data?.length ?? 0) === 0) return { error: "تعذّرت أرشفة السؤال." };
  examsPath(programId);
  return EMPTY_FORM_STATE;
}

// ── معايير الخصم ──

const criterionSchema = z.object({
  programId: z.uuid(),
  label: z.string().trim().min(2, "اسم المعيار مطلوب").max(60, "لا يزيد عن 60 حرفاً"),
  deductionValue: z.coerce.number().positive("قيمة الخصم عدد موجب").max(1000, "قيمة كبيرة"),
  description: z
    .string()
    .trim()
    .max(300, "الوصف لا يزيد عن 300 حرف")
    .transform((v) => (v === "" ? null : v)),
  /** «لم يحفظ» (adr/0083): يصفّر درجة السؤال في النهائي، ولا يُخصم في التجريبي. */
  zeroes: z.boolean(),
});

export async function addCriterion(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = criterionSchema.safeParse({
    programId: form.get("programId"),
    label: form.get("label"),
    deductionValue: form.get("deductionValue"),
    description: String(form.get("description") ?? ""),
    zeroes: form.get("zeroes") === "on",
  });
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error.issues) };
  const denied = await guard(parsed.data.programId);
  if (denied) return denied;

  const db = await createClient();
  // بعد آخرها لا بعددها: العدد يتعادل مع الأخير بعد أي حذف (مراجعة م٥).
  const { data: last } = await db
    .from("deduction_criteria")
    .select("sort_order")
    .eq("program_id", parsed.data.programId)
    .is("question_id", null)
    .is("deleted_at", null)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await db.from("deduction_criteria").insert({
    program_id: parsed.data.programId,
    label: parsed.data.label,
    deduction_value: parsed.data.deductionValue,
    description: parsed.data.description,
    zeroes_question: parsed.data.zeroes,
    sort_order: (last?.sort_order ?? -1) + 1,
  });
  if (error) return { error: "تعذّرت إضافة المعيار." };
  examsPath(parsed.data.programId);
  return { notice: "أُضيف المعيار." };
}

export async function archiveCriterion(programId: string, criterionId: string): Promise<FormState> {
  if (!z.object({ p: z.uuid(), c: z.uuid() }).safeParse({ p: programId, c: criterionId }).success) {
    return { error: "معيار غير معروف." };
  }
  const denied = await guard(programId);
  if (denied) return denied;

  const db = await createClient();
  const { data, error } = await db
    .from("deduction_criteria")
    .update({ deleted_at: nowIso() })
    .eq("id", criterionId)
    .eq("program_id", programId)
    .is("deleted_at", null)
    .select("id");
  if (error || (data?.length ?? 0) === 0) return { error: "تعذّر حذف المعيار." };
  examsPath(programId);
  return EMPTY_FORM_STATE;
}

/**
 * تعديل معيار (`adr/0069`): وصفه دائماً، واسمه وقيمته ما لم يُخصم به —
 * والقاعدة تمنع تعديل المستعمَل وتقول ذلك.
 */
export async function updateCriterion(_prev: FormState, form: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(form.get("criterionId"));
  const parsed = criterionSchema.safeParse({
    programId: form.get("programId"),
    label: form.get("label"),
    deductionValue: form.get("deductionValue"),
    description: String(form.get("description") ?? ""),
    zeroes: form.get("zeroes") === "on",
  });
  if (!id.success) return { error: "معيار غير معروف." };
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error.issues) };
  const denied = await guard(parsed.data.programId);
  if (denied) return denied;

  const db = await createClient();
  const { data: current } = await db
    .from("deduction_criteria")
    .select("label, deduction_value, zeroes_question")
    .eq("id", id.data)
    .eq("program_id", parsed.data.programId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!current) return { error: "المعيار غير موجود." };
  // ما لم يتغيّر لا يُرسَل، فوصف المستعمَل يُعدَّل وحده بلا رفض.
  const changes: { description: string | null; label?: string; deduction_value?: number; zeroes_question?: boolean } = {
    description: parsed.data.description,
  };
  if (current.label !== parsed.data.label) changes.label = parsed.data.label;
  if (Number(current.deduction_value) !== parsed.data.deductionValue) changes.deduction_value = parsed.data.deductionValue;
  if (current.zeroes_question !== parsed.data.zeroes) changes.zeroes_question = parsed.data.zeroes;

  const { data, error } = await db
    .from("deduction_criteria")
    .update(changes)
    .eq("id", id.data)
    .eq("program_id", parsed.data.programId)
    .is("deleted_at", null)
    .select("id");
  if (error) return { error: bankMessage(error, "تعذّر حفظ المعيار.") };
  if ((data?.length ?? 0) === 0) return { error: "لم يُحفظ المعيار — تحقّق من صلاحيتك." };
  examsPath(parsed.data.programId);
  return { notice: "حُفظ المعيار." };
}

export async function moveCriterion(programId: string, criterionId: string, direction: "up" | "down"): Promise<FormState> {
  if (!z.object({ p: z.uuid(), c: z.uuid() }).safeParse({ p: programId, c: criterionId }).success) {
    return { error: "معيار غير معروف." };
  }
  const denied = await guard(programId);
  if (denied) return denied;

  const db = await createClient();
  const { data, error } = await db
    .from("deduction_criteria")
    .select("id, sort_order")
    .eq("program_id", programId)
    .is("question_id", null)
    .is("deleted_at", null)
    .order("sort_order")
    .order("created_at");
  if (error || !(await renumber(db, "deduction_criteria", data ?? [], criterionId, direction))) {
    return { error: "تعذّر ترتيب المعيار." };
  }
  examsPath(programId);
  return EMPTY_FORM_STATE;
}

// ── أنماط الأسئلة (adr/0069) ──

const DIFFICULTY = z.enum(["easy", "medium", "hard"], "اختر الصعوبة");

const patternSchema = z.object({
  programId: z.uuid(),
  patternId: z.uuid().optional(),
  name: z.string().trim().min(2, "اسم النمط من حرفين").max(60, "لا يزيد عن 60 حرفاً"),
  difficulty: DIFFICULTY,
  position: optionalNumber(z.number().int().min(1, "من 1")),
  openingDeduction: optionalNumber(z.number().min(0, "من 0").max(10, "لا يزيد عن 10")),
  overrideReason: z.string().trim().max(500, "السبب لا يزيد عن 500 حرف").optional(),
});

/**
 * ترتيبٌ بعد آخر أنماط صعوبةٍ — النمط الجديد أو المنقول إليها يأتي بعدها.
 * بعد أكبرها لا بعددها: العدد يتعادل مع الأخير بعد أرشفةٍ أو تعديلٍ رجعي (مراجعة م١).
 */
async function nextOrder(db: Awaited<ReturnType<typeof createClient>>, programId: string, difficulty: "easy" | "medium" | "hard") {
  const { data } = await db
    .from("question_patterns")
    .select("sort_order")
    .eq("program_id", programId)
    .eq("difficulty", difficulty)
    .is("deleted_at", null)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data?.sort_order ?? -1) + 1;
}

function patternMessage(error: { code?: string; message: string }, fallback: string): string {
  if (error.code === "23505") return "في البرنامج نمطٌ بهذا الاسم.";
  return bankMessage(error, fallback);
}

/**
 * إضافة نمط أو تعديله. الاسم حرّ دائماً، والصعوبة والترتيب يُقفلان ببدء اختبارٍ
 * موزَّع في البرنامج — فتغييرهما بعده تعديلٌ رجعي بسببٍ يُسجَّل (`fn_override_pattern`).
 */
export async function savePattern(_prev: FormState, form: FormData): Promise<FormState> {
  const text = (key: string) => {
    const v = form.get(key);
    return typeof v === "string" && v.trim() !== "" ? v : undefined;
  };
  const parsed = patternSchema.safeParse({
    programId: form.get("programId"),
    patternId: text("patternId"),
    name: form.get("name"),
    difficulty: form.get("difficulty"),
    position: text("position"),
    openingDeduction: text("openingDeduction"),
    overrideReason: text("overrideReason"),
  });
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error.issues) };
  const v = parsed.data;
  const denied = await guard(v.programId);
  if (denied) return denied;

  const db = await createClient();
  if (!v.patternId) {
    const { error } = await db.from("question_patterns").insert({
      program_id: v.programId,
      name: v.name,
      difficulty: v.difficulty,
      sort_order: await nextOrder(db, v.programId, v.difficulty),
      opening_deduction: v.openingDeduction ?? null,
    });
    if (error) return { error: patternMessage(error, "تعذّرت إضافة النمط.") };
    examsPath(v.programId);
    return { notice: "أُضيف النمط." };
  }

  const { data: current } = await db
    .from("question_patterns")
    .select("difficulty")
    .eq("id", v.patternId)
    .eq("program_id", v.programId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!current) return { error: "النمط غير موجود." };

  // الاسم أولاً ثم التعديل الرجعي: فإن رُفض الاسم (مكرّر) لم يُسجَّل تعديلٌ رجعي لم يُحفظ معه (مراجعة م٤).
  const moved = !v.overrideReason && current.difficulty !== v.difficulty;
  const { data, error } = await db
    .from("question_patterns")
    .update({
      name: v.name,
      // بلا سببٍ رجعي يُحفظ مباشرة، والحارس يرفضه إن تغيّر بعد القفل.
      ...(v.overrideReason ? {} : { opening_deduction: v.openingDeduction ?? null }),
      ...(moved ? { difficulty: v.difficulty, sort_order: await nextOrder(db, v.programId, v.difficulty) } : {}),
    })
    .eq("id", v.patternId)
    .eq("program_id", v.programId)
    .is("deleted_at", null)
    .select("id");
  if (error) return { error: patternMessage(error, "تعذّر حفظ النمط.") };
  if ((data?.length ?? 0) === 0) return { error: "لم يُحفظ النمط — تحقّق من صلاحيتك." };
  if (v.overrideReason) {
    const { error: overrideError } = await db.rpc("fn_override_pattern", {
      p_pattern_id: v.patternId,
      p_changes: {
        difficulty: v.difficulty,
        opening_deduction: v.openingDeduction ?? "",
        ...(v.position ? { position: v.position } : {}),
      } as unknown as Json,
      p_reason: v.overrideReason,
    });
    examsPath(v.programId);
    if (overrideError) return { error: bankMessage(overrideError, "حُفظ الاسم، وتعذّر التعديل الرجعي.") };
  }
  examsPath(v.programId);
  return { notice: "حُفظ النمط." };
}

/** ترتيب النمط داخل صعوبته — الأعلى الأصعب، وإليه تذهب زيادة القسمة. */
export async function movePattern(programId: string, patternId: string, direction: "up" | "down"): Promise<FormState> {
  if (!z.object({ p: z.uuid(), q: z.uuid() }).safeParse({ p: programId, q: patternId }).success) {
    return { error: "نمط غير معروف." };
  }
  const denied = await guard(programId);
  if (denied) return denied;

  const db = await createClient();
  const { data: locked } = await db.rpc("fn_patterns_locked", { p_program_id: programId });
  if (locked) return { error: "بدأ اختبارٌ موزَّع في البرنامج — غيّر الترتيب من «تعديل» بسببٍ يُسجَّل." };
  const { data: pattern } = await db
    .from("question_patterns")
    .select("difficulty")
    .eq("id", patternId)
    .eq("program_id", programId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!pattern) return { error: "النمط غير موجود." };
  const { data, error } = await db
    .from("question_patterns")
    .select("id, sort_order")
    .eq("program_id", programId)
    .eq("difficulty", pattern.difficulty)
    .is("deleted_at", null)
    .order("sort_order")
    .order("created_at");
  if (error || !(await renumber(db, "question_patterns", data ?? [], patternId, direction))) {
    return { error: "تعذّر ترتيب النمط." };
  }
  examsPath(programId);
  return EMPTY_FORM_STATE;
}

/** أرشفة نمط — تُرفض وعليه أسئلةٌ حيّة، والقاعدة تقول كم. */
export async function archivePattern(programId: string, patternId: string): Promise<FormState> {
  if (!z.object({ p: z.uuid(), q: z.uuid() }).safeParse({ p: programId, q: patternId }).success) {
    return { error: "نمط غير معروف." };
  }
  const denied = await guard(programId);
  if (denied) return denied;

  const db = await createClient();
  const { data, error } = await db
    .from("question_patterns")
    .update({ deleted_at: nowIso() })
    .eq("id", patternId)
    .eq("program_id", programId)
    .is("deleted_at", null)
    .select("id");
  if (error) return { error: bankMessage(error, "تعذّرت أرشفة النمط.") };
  if ((data?.length ?? 0) === 0) return { error: "تعذّرت أرشفة النمط." };
  examsPath(programId);
  return { notice: "أُرشف النمط." };
}

export type ParentOption = { id: string; text: string; usage: "remote" | "oral" | "both"; trackId: string | null };

/** الأصول الممكنة لسؤال: أسئلة البرنامج الحيّة التي لا تتبع غيرها، بالبحث في نصّها. */
export async function searchParents(programId: string, query: string, exceptId: string | null): Promise<ParentOption[]> {
  if (!z.uuid().safeParse(programId).success) return [];
  if (exceptId !== null && !z.uuid().safeParse(exceptId).success) return [];
  if (await guard(programId)) return [];
  const db = await createClient();
  let q = db
    .from("questions")
    .select("id, text, usage, track_id")
    .eq("program_id", programId)
    .is("deleted_at", null)
    .is("parent_question_id", null)
    .order("created_at", { ascending: false })
    .limit(20);
  const term = query.trim().slice(0, 100).replace(/[%_,()]/g, "");
  if (term) q = q.ilike("text", `%${term}%`);
  if (exceptId) q = q.neq("id", exceptId);
  const { data } = await q;
  return (data ?? []).map((r) => ({ id: r.id, text: r.text, usage: r.usage, trackId: r.track_id }));
}
