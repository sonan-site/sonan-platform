import "server-only";
import type { createClient } from "@/lib/db/server";
import type { TrackShare } from "@/lib/plans/engine";
import { withStarts, type Material } from "@/lib/programs/material";

type Db = Awaited<ReturnType<typeof createClient>>;

type Payload = {
  forms: {
    section_label: string;
    unit_singular: string;
    unit_one: string;
    unit_two: string;
    unit_few: string;
    unit_many: string;
    registration_prefix: string | null;
  } | null;
  sections: { id: string; name: string; unit_count: number }[];
  ranges: { track_id: string; from: number; to: number; sort_order: number }[];
};

export type SlotMaterial = { material: Material; shares: Map<string, TrackShare>; registrationPrefix: string | null };

/**
 * مادة البرنامج لعرض مقادير موعد (adr/0066) — صيغ الوحدة وأقسامها ونطاقات المسارات المحجوز بها.
 * من `fn_recital_material`: للمسمّع المعيَّن ولمن يقرأ البرنامج معاً، فالمسمّع لا يقرأ جداول المادة.
 */
export async function loadSlotMaterial(db: Db, slotId: string): Promise<SlotMaterial | null> {
  const { data, error } = await db.rpc("fn_recital_material", { p_slot_id: slotId });
  if (error || !data) return null;
  const payload = data as unknown as Payload;
  if (!payload.forms) return null;

  const shares = new Map<string, TrackShare>();
  for (const r of payload.ranges) {
    const share = shares.get(r.track_id) ?? { id: r.track_id, name: "", ranges: [] };
    share.ranges.push({ from: r.from, to: r.to, sortOrder: r.sort_order });
    shares.set(r.track_id, share);
  }
  return {
    material: {
      forms: {
        sectionLabel: payload.forms.section_label,
        singular: payload.forms.unit_singular,
        one: payload.forms.unit_one,
        two: payload.forms.unit_two,
        few: payload.forms.unit_few,
        many: payload.forms.unit_many,
      },
      sections: withStarts(payload.sections),
    },
    shares,
    registrationPrefix: payload.forms.registration_prefix,
  };
}
