"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/auth/form-state";
import { canRecite } from "@/lib/bookings/reciter";
import { createClient } from "@/lib/db/server";
import { userMessage } from "@/lib/db/messages";
import { z } from "@/lib/validation/z";

/**
 * رصد المسمّع بالواجبات (adr/0066). الدالة تحرس كل شيء: أنه مسمّعٌ معيَّن في الموعد بصلاحيته،
 * وأن النافذة مفتوحة، وأن المدى داخل خطة الطالب ولم يُرصد منه شيء.
 */
const ids = z.object({ slotId: z.uuid(), bookingId: z.uuid() });
const BAD: FormState = { error: "الطلب غير صالح — أعد فتح الصفحة." };

function refresh(slotId: string, bookingId: string): void {
  revalidatePath(`/recite/${slotId}/${bookingId}`);
  revalidatePath(`/recite/${slotId}`);
  revalidatePath("/recite");
}

export async function recordRecital(slotId: string, bookingId: string, fromDay: number, toDay: number): Promise<FormState> {
  const ok =
    ids.safeParse({ slotId, bookingId }).success &&
    Number.isInteger(fromDay) &&
    Number.isInteger(toDay) &&
    fromDay >= 1 &&
    toDay >= fromDay;
  if (!ok) return BAD;
  if (!(await canRecite())) return { error: "لا تحمل صلاحية التسميع." };
  const db = await createClient();
  const { error } = await db.rpc("fn_record_recital", { p_booking_id: bookingId, p_from_day: fromDay, p_to_day: toDay });
  if (error) return { error: userMessage(error, "تعذّر حفظ الرصد.") };
  refresh(slotId, bookingId);
  return { notice: "حُفظ الرصد." };
}

export async function undoRecital(slotId: string, bookingId: string, recitalId: string): Promise<FormState> {
  if (!ids.safeParse({ slotId, bookingId }).success || !z.uuid().safeParse(recitalId).success) return BAD;
  if (!(await canRecite())) return { error: "لا تحمل صلاحية التسميع." };
  const db = await createClient();
  const { error } = await db.rpc("fn_undo_recital", { p_recital_id: recitalId });
  if (error) return { error: userMessage(error, "تعذّر حذف الرصد.") };
  refresh(slotId, bookingId);
  return { notice: "حُذف الرصد." };
}
