"use server";

import { revalidatePath } from "next/cache";
import { toFieldErrors, type FormState } from "@/lib/auth/form-state";
import { createClient } from "@/lib/db/server";
import { groupLinkSchema } from "@/lib/group-link/group-link";
import { authorizeRequest } from "@/lib/permissions/server";

/**
 * رابط مجموعة البرنامج (adr/0071): يُضبط أو يُفرَّغ. والقاعدة تفرض الشكل والصلاحية وتكتب التدقيق
 * (`fn_set_group_link`) — والفارغ يُخفي البطاقة عن المشاركين فوراً.
 */
export async function saveGroupLink(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = groupLinkSchema.safeParse({
    programId: form.get("programId"),
    link: form.get("link") ?? "",
    name: form.get("name") ?? "",
    imagePath: form.get("imagePath") ?? "",
  });
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error.issues) };
  const v = parsed.data;

  const authz = await authorizeRequest({ permission: "programs.write", programId: v.programId, resourceProgramId: v.programId });
  if (!authz.ok) return { error: authz.message };

  const db = await createClient();
  const { error } = await db.rpc("fn_set_group_link", {
    p_program_id: v.programId,
    p_link: v.link,
    p_name: v.name,
    p_image_path: v.link === "" ? "" : v.imagePath,
  });
  if (error) {
    return { error: error.code === "P0002" ? "لم تصل الصورة. ارفعها من جديد." : "تعذّر حفظ رابط المجموعة." };
  }
  revalidatePath(`/programs/${v.programId}`);
  return { notice: v.link === "" ? "فُرّغ الرابط، واختفت البطاقة عن المشاركين." : "حُفظ رابط المجموعة. تظهر البطاقة لمن يفتح المنصة." };
}
