"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/lib/auth/form-state";
import { createClient } from "@/lib/db/server";
import { formatNumber } from "@/lib/format";
import { authorizeRequest } from "@/lib/permissions/server";
import { z } from "@/lib/validation/z";

const ARABIC = /[؀-ۿ]/;

/** إعلان التجريبي في الجرس (`adr/0073`): مرةً للاختبار، وفي نافذته وحدها — والحكم في `fn_announce_trial`. */
export async function announceTrial(programId: string, examId: string): Promise<FormState> {
  if (!z.uuid().safeParse(programId).success || !z.uuid().safeParse(examId).success) return { error: "اختبار غير معروف." };
  const authz = await authorizeRequest({ permission: "exams.manage", programId, resourceProgramId: programId });
  if (!authz.ok) return { error: authz.message };
  const db = await createClient();
  const { data, error } = await db.rpc("fn_announce_trial", { p_exam_id: examId });
  if (error) return { error: ARABIC.test(error.message) ? error.message : "تعذّر الإعلان." };
  revalidatePath(`/programs/${programId}/exams/${examId}/trial`);
  const n = Number(data ?? 0);
  return { notice: n > 0 ? `وصل الإعلان ${formatNumber(n)} مشاركاً.` : "وصل الإعلان من قبل لكل من يحقّ له." };
}
