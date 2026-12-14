"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button, Field, FormActions, Input } from "@/components/shared/form";
import { Muted, StepForm } from "@/components/shared/steps";
import { createClient } from "@/lib/db/browser";
import { EMPTY_FORM_STATE, type FormState } from "@/lib/auth/form-state";
import { GROUP_MEDIA_BUCKET, groupImagePath } from "@/lib/group-link/group-link";
import { prepareVoiceImage } from "@/lib/voices/prepare-image";
import { saveGroupLink } from "./group-link-actions";

export type GroupLinkValues = { link: string; name: string; imagePath: string | null; imageUrl: string | null };

/**
 * رابط مجموعة البرنامج (adr/0071): رابط دعوة واتساب واسمها وتصميمٌ اختياري. يظهر للمشارك بطاقةً عائمة
 * عند فتحه المنصة، ومن دخل ومن لم يدخل في «المشاركون ← المجموعة».
 *
 * الصورة لا تُرسل إلى الخادم (حدّ جسم الطلب): تُعاد ترميزها هنا JPEG وتُرفع إلى الحاوية العامة، ثم يُحفظ مسارها.
 */
export function GroupLinkForm({ programId, values }: { programId: string; values: GroupLinkValues | null }) {
  const [removeImage, setRemoveImage] = useState(false);
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const file = form.get("image");
    form.delete("image");
    form.set("imagePath", removeImage ? "" : (values?.imagePath ?? ""));
    if (file instanceof File && file.size > 0) {
      const prepared = await prepareVoiceImage(file);
      if ("error" in prepared) return { fieldErrors: { image: prepared.error } };
      const path = groupImagePath(programId, crypto.randomUUID());
      const { error } = await createClient()
        .storage.from(GROUP_MEDIA_BUCKET)
        .upload(path, prepared.blob, { contentType: "image/jpeg", upsert: false });
      if (error) return { fieldErrors: { image: "تعذّر رفع الصورة. جرّب مرة أخرى." } };
      form.set("imagePath", path);
    }
    return saveGroupLink(prev, form);
  }, EMPTY_FORM_STATE);
  const errors = state.fieldErrors ?? {};

  return (
    <details style={{ marginBlockEnd: "var(--space-8)" }} open={values !== null}>
      <summary style={{ cursor: "pointer", fontWeight: "var(--weight-medium)" }}>رابط مجموعة البرنامج</summary>
      <StepForm title="رابط مجموعة البرنامج" action={action} state={state}>
        <input type="hidden" name="programId" value={programId} />
        <Muted>
          يظهر لكل مشارك يفتح المنصة بطاقةً تدعوه إلى المجموعة، ثم تسأله «هل دخلت؟». تفريغ الرابط يُخفيها عن الجميع.{" "}
          <Link href={`/programs/${programId}/participants/group`}>من دخل ومن لم يدخل ←</Link>
        </Muted>
        <Field id="link" label="رابط الدعوة" hint="من الواتساب: معلومات المجموعة ← دعوة عبر رابط ← نسخ الرابط" error={errors.link}>
          <Input
            id="link"
            name="link"
            latin
            inputMode="url"
            placeholder="https://chat.whatsapp.com/…"
            defaultValue={values?.link ?? ""}
            invalid={Boolean(errors.link)}
          />
        </Field>
        <Field id="name" label="اسم المجموعة" hint="كما يراه المشارك: «انضم لمجموعة {الاسم}»" error={errors.name}>
          <Input id="name" name="name" maxLength={60} defaultValue={values?.name ?? ""} invalid={Boolean(errors.name)} />
        </Field>
        <Field
          id="image"
          label="تصميم الدعوة"
          hint="اختياري — PNG أو JPEG أو WebP. يُصغَّر قبل الرفع، ويفتحه المشارك كاملاً من البطاقة"
          error={errors.image ?? errors.imagePath}
        >
          <input id="image" name="image" type="file" accept="image/png,image/jpeg,image/webp" />
        </Field>
        {values?.imageUrl && !removeImage ? (
          <Muted>
            التصميم الحالي: <a href={values.imageUrl} target="_blank" rel="noreferrer">اعرضه</a> ·{" "}
            <Button onClick={() => setRemoveImage(true)}>احذف التصميم</Button>
          </Muted>
        ) : null}
        <FormActions>
          <Button type="submit" variant="primary" pending={pending}>
            احفظ الرابط
          </Button>
        </FormActions>
      </StepForm>
    </details>
  );
}
