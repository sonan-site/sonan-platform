"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/validation/z";
import { toFieldErrors, type FormState } from "@/lib/auth/form-state";
import { createClient } from "@/lib/db/server";
import { userMessage } from "@/lib/db/messages";
import { riyadhMoment, toDateInput } from "@/lib/format";
import { authorizeRequest } from "@/lib/permissions/server";
import { WHOLE_DAY_MINUTES } from "@/lib/bookings/words";

/**
 * حجز المواعيد — إعداد الإدارة (adr/0065). الكتابة كلها بدوال القاعدة، وهي تحرس الصلاحية
 * وتسجّل في سجل التدقيق؛ والحارس هنا يردّ برسالةٍ قبل النداء.
 */
async function guard(programId: string): Promise<FormState | null> {
  const authz = await authorizeRequest({ permission: "programs.write", programId, resourceProgramId: programId });
  return authz.ok ? null : { error: authz.message };
}

function refresh(programId: string): void {
  revalidatePath(`/programs/${programId}/bookings`, "layout");
}

const text = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
};
const optionalInt = (max: number, message: string) =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : v),
    z.coerce.number().int(message).min(1, message).max(max, message).optional(),
  );

const typeSchema = z
  .object({
    programId: z.uuid(),
    typeId: z.uuid().optional(),
    name: z.string().trim().min(2, "اسم النوع مطلوب").max(80, "الاسم لا يزيد عن 80 حرفاً"),
    description: z.string().trim().max(500, "الوصف لا يزيد عن 500 حرف"),
    visible: z.boolean(),
    mode: z.enum(["in_person", "remote"]),
    quota: optionalInt(100, "الرصيد من 1 إلى 100، أو اتركه فارغاً بلا حد"),
    cutoffHours: z.coerce.number().int("عدد ساعات صحيح").min(0, "صفر فأكثر").max(720, "لا يزيد عن 720 ساعة"),
    trackIds: z.array(z.uuid()),
    rangeEnabled: z.boolean(),
    rangeMax: optionalInt(10000, "الحد عدد موجب، أو اتركه فارغاً بلا حد"),
    executors: z.coerce.number().int("عدد صحيح").min(1, "من 1 إلى 20").max(20, "من 1 إلى 20"),
    reception: z.enum(["queued", "first_come"]),
    recitalEnabled: z.boolean(),
    recitalEditHours: z.coerce.number().int("عدد ساعات صحيح").min(0, "صفر فأكثر").max(720, "لا يزيد عن 720 ساعة"),
    examId: z.uuid().nullable(),
  });

/** تعريف نوع حجز أو تعديله — نموذجٌ واحد، و`typeId` يفرّق بينهما. */
export async function saveBookingType(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = typeSchema.safeParse({
    programId: form.get("programId"),
    typeId: text(form, "typeId"),
    name: form.get("name"),
    description: String(form.get("description") ?? ""),
    visible: form.get("visible") === "on",
    mode: form.get("mode"),
    quota: text(form, "quota"),
    cutoffHours: form.get("cutoffHours"),
    trackIds: form.getAll("trackIds").map(String),
    rangeEnabled: form.get("rangeEnabled") === "on",
    rangeMax: text(form, "rangeMax"),
    executors: form.get("executors"),
    reception: form.get("reception"),
    recitalEnabled: form.get("recitalEnabled") === "on",
    recitalEditHours: form.get("recitalEditHours") ?? 24,
    examId: text(form, "examId") ?? null,
  });
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error.issues) };
  const v = parsed.data;
  const denied = await guard(v.programId);
  if (denied) return denied;

  const db = await createClient();
  // شرط التأهل (adr/0079) يُضبط قبل الإظهار: إظهار النوع يُشعِر، والإشعار يتبع الشرط.
  // فالقائم يُربط أولاً، والجديد يُنشأ مخفياً ثم يُربط ثم يُحفظ بإظهاره.
  if (v.typeId) {
    const { error } = await db.rpc("fn_set_booking_type_exam", {
      p_type_id: v.typeId,
      p_exam_id: v.examId as unknown as string,
    });
    if (error) return { error: userMessage(error, "تعذّر ضبط شرط التأهل.") };
  }
  const save = (typeId: string | undefined, visible: boolean) =>
    db.rpc("fn_save_booking_type", {
    p_program_id: v.programId,
    p_id: typeId ?? (null as unknown as string),
    p_name: v.name,
    p_description: v.description,
    p_visible: visible,
    p_mode: v.mode,
    p_quota: v.quota ?? (null as unknown as number),
    p_cutoff_hours: v.cutoffHours,
    p_track_ids: v.trackIds,
    p_range_enabled: v.rangeEnabled,
    p_range_max_units: v.rangeMax ?? (null as unknown as number),
    p_executors: v.executors,
    p_reception: v.reception,
    p_recital_enabled: v.recitalEnabled,
    p_recital_edit_hours: v.recitalEditHours,
  });
  const gatedNew = !v.typeId && v.examId !== null;
  const { data: savedId, error } = await save(v.typeId, gatedNew ? false : v.visible);
  if (error) {
    const msg = userMessage(error, "تعذّر حفظ نوع الحجز.");
    // الربط سبق الحفظ في القائم ونفذ — فيُقال ذلك بدل أن يُظنّ أن شيئاً لم يتغيّر.
    return { error: v.typeId ? `ضُبط شرط التأهل، ولم تُحفظ بقية التعديلات: ${msg}` : msg };
  }
  if (gatedNew) {
    const linked = await db.rpc("fn_set_booking_type_exam", { p_type_id: savedId, p_exam_id: v.examId as string });
    if (linked.error) return { error: userMessage(linked.error, "عُرِّف النوع مخفياً وتعذّر ضبط شرط التأهل.") };
    if (v.visible) {
      const shown = await save(savedId, true);
      if (shown.error) return { error: userMessage(shown.error, "عُرِّف النوع مخفياً بشرطه وتعذّر إظهاره.") };
    }
  }
  refresh(v.programId);
  return { notice: v.typeId ? "حُفظ نوع الحجز." : "عُرِّف نوع الحجز. أضِف مواعيده." };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const slotSchema = z.object({
  programId: z.uuid(),
  typeId: z.uuid(),
  slotId: z.uuid().optional(),
  day: z
    .string()
    .regex(DAY, "اختر اليوم من التقويم")
    // تاريخٌ موجود: «٣١ فبراير» ينزلق إلى مارس فلا يعود يومه.
    .refine((d) => {
      try {
        return toDateInput(riyadhMoment(d, "12:00")) === d;
      } catch {
        return false;
      }
    }, "اختر اليوم من التقويم"),
  // الموعد بلا وقت يومٌ كامل (adr/0066): منتصف ليل الرياض ومدته ١٤٤٠ — فلا يُطلب وقتٌ ولا مدة.
  wholeDay: z.boolean(),
  time: z.string().regex(TIME, "اختر وقت البدء"),
  duration: z.coerce.number().int("بالدقائق").min(5, "من 5 دقائق إلى 24 ساعة").max(1440, "من 5 دقائق إلى 24 ساعة"),
  place: z.string().trim().min(2, "المكان أو الرابط مطلوب").max(300, "لا يزيد عن 300 حرف"),
  capacity: z.coerce.number().int("عدد صحيح").min(1, "من 1 إلى 1000").max(1000, "من 1 إلى 1000"),
  executors: optionalInt(20, "من 1 إلى 20، أو اتركه فارغاً ليرث النوع"),
});

/** إضافة موعدٍ أو تعديله — اليوم والوقت بتوقيت الرياض. */
export async function saveBookingSlot(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = slotSchema.safeParse({
    programId: form.get("programId"),
    typeId: form.get("typeId"),
    slotId: text(form, "slotId"),
    day: String(form.get("day") ?? ""),
    wholeDay: form.get("wholeDay") === "on",
    time: form.get("wholeDay") === "on" ? "00:00" : String(form.get("time") ?? ""),
    duration: form.get("wholeDay") === "on" ? WHOLE_DAY_MINUTES : form.get("duration"),
    place: form.get("place"),
    capacity: form.get("capacity"),
    executors: text(form, "executors"),
  });
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error.issues) };
  const v = parsed.data;
  const denied = await guard(v.programId);
  if (denied) return denied;

  const db = await createClient();
  const { error } = await db.rpc("fn_save_booking_slot", {
    p_type_id: v.typeId,
    p_id: v.slotId ?? (null as unknown as string),
    p_starts_at: riyadhMoment(v.day, v.time),
    p_duration_minutes: v.duration,
    p_place: v.place,
    p_capacity: v.capacity,
    p_executors: v.executors ?? (null as unknown as number),
  });
  if (error) return { error: userMessage(error, "تعذّر حفظ الموعد.") };
  refresh(v.programId);
  return { notice: v.slotId ? "حُفظ الموعد." : "أُضيف الموعد." };
}

const pair = z.object({ id: z.uuid(), programId: z.uuid() });
const BAD: FormState = { error: "الطلب غير صالح — أعد فتح الصفحة." };

export async function archiveBookingType(typeId: string, programId: string): Promise<FormState> {
  if (!pair.safeParse({ id: typeId, programId }).success) return BAD;
  const denied = await guard(programId);
  if (denied) return denied;
  const db = await createClient();
  const { error } = await db.rpc("fn_archive_booking_type", { p_type_id: typeId });
  if (error) return { error: userMessage(error, "تعذّرت أرشفة النوع.") };
  refresh(programId);
  return { notice: "أُرشف نوع الحجز." };
}

export async function archiveBookingSlot(slotId: string, programId: string): Promise<FormState> {
  if (!pair.safeParse({ id: slotId, programId }).success) return BAD;
  const denied = await guard(programId);
  if (denied) return denied;
  const db = await createClient();
  const { error } = await db.rpc("fn_archive_booking_slot", { p_slot_id: slotId });
  if (error) return { error: userMessage(error, "تعذّرت أرشفة الموعد.") };
  refresh(programId);
  return { notice: "أُرشف الموعد." };
}

/** إلغاء الإدارة لحجزٍ ولو بعد الإغلاق — بسببٍ إلزامي. */
export async function adminCancelBooking(bookingId: string, programId: string, reason: string): Promise<FormState> {
  if (!pair.safeParse({ id: bookingId, programId }).success) return BAD;
  const denied = await guard(programId);
  if (denied) return denied;
  const db = await createClient();
  const { error } = await db.rpc("fn_admin_cancel_booking", { p_booking_id: bookingId, p_reason: reason });
  if (error) return { error: userMessage(error, "تعذّر إلغاء الحجز.") };
  refresh(programId);
  return { notice: "أُلغي الحجز، وأُعيد ترقيم الدور." };
}

/** تعيين مسمّعٍ برقم منفّذ في موعد، أو إخلاؤه بفارغ (adr/0066). */
export async function setSlotReciter(
  programId: string,
  slotId: string,
  executorNo: number,
  userId: string | null,
): Promise<FormState> {
  const ok =
    pair.safeParse({ id: slotId, programId }).success &&
    Number.isInteger(executorNo) &&
    executorNo >= 1 &&
    executorNo <= 20 &&
    (userId === null || z.uuid().safeParse(userId).success);
  if (!ok) return BAD;
  const denied = await guard(programId);
  if (denied) return denied;
  const db = await createClient();
  const { error } = await db.rpc("fn_set_slot_reciter", {
    p_slot_id: slotId,
    p_executor_no: executorNo,
    // إخلاء الرقم: الدالة تقبل الفارغ، والأنواع المولَّدة لا تعرف ذلك.
    p_user_id: userId as string,
  });
  if (error) return { error: userMessage(error, "تعذّر تعيين المسمّع.") };
  refresh(programId);
  return { notice: userId ? "عُيّن المسمّع." : "أُخلي رقم المنفّذ." };
}

/** رصد الإدارة لمدى واجبات — من يوم الموعد فما بعده، بسببٍ في سجل التدقيق (adr/0066). */
export async function adminRecordRecital(
  programId: string,
  slotId: string,
  bookingId: string,
  fromDay: number,
  toDay: number,
  reason: string,
): Promise<FormState> {
  const ok =
    pair.safeParse({ id: bookingId, programId }).success &&
    z.uuid().safeParse(slotId).success &&
    Number.isInteger(fromDay) &&
    Number.isInteger(toDay) &&
    fromDay >= 1 &&
    toDay >= fromDay;
  if (!ok) return BAD;
  const denied = await guard(programId);
  if (denied) return denied;
  const db = await createClient();
  const { error } = await db.rpc("fn_admin_record_recital", {
    p_booking_id: bookingId,
    p_from_day: fromDay,
    p_to_day: toDay,
    p_reason: reason,
  });
  if (error) return { error: userMessage(error, "تعذّر حفظ الرصد.") };
  refresh(programId);
  return { notice: "حُفظ الرصد، وسُجّل السبب." };
}

/** حذف الإدارة لرصدٍ — بسببٍ في سجل التدقيق (adr/0066). */
export async function adminUndoRecital(programId: string, recitalId: string, reason: string): Promise<FormState> {
  if (!pair.safeParse({ id: recitalId, programId }).success) return BAD;
  const denied = await guard(programId);
  if (denied) return denied;
  const db = await createClient();
  const { error } = await db.rpc("fn_admin_undo_recital", { p_recital_id: recitalId, p_reason: reason });
  if (error) return { error: userMessage(error, "تعذّر حذف الرصد.") };
  refresh(programId);
  return { notice: "حُذف الرصد، وسُجّل السبب." };
}
