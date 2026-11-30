"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/auth/form-state";
import { createClient } from "@/lib/db/server";
import { userMessage } from "@/lib/db/messages";
import { z } from "@/lib/validation/z";

/**
 * حجز المشارك (adr/0065). **بلا فحص صلاحية هنا عن قصد** — كنمط الرصد: دوال الحجز تفحص أن المستدعي
 * صاحب المشاركة، والرصيد والسعة والإغلاق والمقدار، تحت قفل. ورسائلها عربية تُعرض كما هي.
 */

const ids = z.object({ participantId: z.uuid(), id: z.uuid() });
const range = z
  .object({ from: z.number().int().positive().nullable(), to: z.number().int().positive().nullable() })
  .refine((r) => (r.from === null) === (r.to === null), "حدّد المقدار: من وحدةٍ إلى وحدة");

function refresh(participantId: string): void {
  revalidatePath(`/journey/${participantId}/bookings`);
  revalidatePath(`/journey/${participantId}`);
}

const INVALID: FormState = { error: "الطلب غير صالح — أعد فتح الصفحة." };

export async function bookSlot(input: {
  participantId: string;
  slotId: string;
  from: number | null;
  to: number | null;
}): Promise<FormState> {
  const key = ids.safeParse({ participantId: input.participantId, id: input.slotId });
  const span = range.safeParse({ from: input.from, to: input.to });
  if (!key.success) return INVALID;
  if (!span.success) return { error: span.error.issues[0]?.message ?? INVALID.error };

  const db = await createClient();
  const { error } = await db.rpc("fn_book_slot", {
    p_participant_id: key.data.participantId,
    p_slot_id: key.data.id,
    ...(span.data.from !== null && span.data.to !== null ? { p_from: span.data.from, p_to: span.data.to } : {}),
  });
  if (error) return { error: userMessage(error, "تعذّر الحجز — حاول مرة أخرى.") };
  refresh(key.data.participantId);
  return { notice: "تمّ حجزك." };
}

export async function cancelMyBooking(participantId: string, bookingId: string): Promise<FormState> {
  const key = ids.safeParse({ participantId, id: bookingId });
  if (!key.success) return INVALID;
  const db = await createClient();
  const { error } = await db.rpc("fn_cancel_booking", { p_booking_id: key.data.id });
  if (error) return { error: userMessage(error, "تعذّر الإلغاء — حاول مرة أخرى.") };
  refresh(key.data.participantId);
  return { notice: "أُلغي حجزك، وعاد إلى رصيدك." };
}

/** تعديل الحجز: مقدارٌ جديد في الموعد نفسه، أو نقلٌ إلى موعدٍ آخر من نوعه (ذرّياً). */
export async function changeMyBooking(input: {
  participantId: string;
  bookingId: string;
  currentSlotId: string;
  slotId: string;
  from: number | null;
  to: number | null;
}): Promise<FormState> {
  const key = ids.safeParse({ participantId: input.participantId, id: input.bookingId });
  const slot = z.uuid().safeParse(input.slotId);
  const span = range.safeParse({ from: input.from, to: input.to });
  if (!key.success || !slot.success) return INVALID;
  if (!span.success) return { error: span.error.issues[0]?.message ?? INVALID.error };

  const db = await createClient();
  if (slot.data === input.currentSlotId) {
    if (span.data.from === null || span.data.to === null) return { notice: "لا تغيير." };
    const { error } = await db.rpc("fn_change_booking_range", {
      p_booking_id: key.data.id,
      p_from: span.data.from,
      p_to: span.data.to,
    });
    if (error) return { error: userMessage(error, "تعذّر التعديل — حاول مرة أخرى.") };
  } else {
    const { error } = await db.rpc("fn_move_booking", {
      p_booking_id: key.data.id,
      p_slot_id: slot.data,
      ...(span.data.from !== null && span.data.to !== null ? { p_from: span.data.from, p_to: span.data.to } : {}),
    });
    if (error) return { error: userMessage(error, "تعذّر النقل — حاول مرة أخرى.") };
  }
  refresh(key.data.participantId);
  return { notice: "عُدّل حجزك." };
}
