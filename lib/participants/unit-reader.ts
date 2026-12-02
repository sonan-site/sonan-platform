/**
 * عارض نصوص الوحدات للمشارك (`adr/0067`) — منطقٌ خالص بلا قاعدة.
 *
 * الواجب يحمل مقاطع نطاقه بالأرقام المتّصلة (`spanParts`)، والعارض يمرّ عليها وحدةً
 * وحدة. والنصوص تُجلب نافذةً نافذة، فالنطاق الطويل (مراجعةٌ تراكمية) لا يُجلب كله.
 */

import { unitOpening, unitText, type Material } from "@/lib/programs/material";

/** وحداتٌ تُجلب معاً — النافذة الأولى مع الصفحة في «ظاهر»، وما بعدها عند بلوغها. */
export const UNIT_WINDOW = 12;

export type UnitTextPayload = { sequence: number; opening: string | null; fullText: string | null; attribution: string | null };

/** صفٌّ من الوحدات كما يراه العارض: أول الكلمات المكتوب، وإلا المشتقّ. */
export function toUnitText(u: {
  sequence: number;
  label: string | null;
  full_text: string | null;
  attribution: string | null;
}): UnitTextPayload {
  return { sequence: u.sequence, opening: unitOpening(u.label, u.full_text), fullText: u.full_text, attribution: u.attribution };
}

export type ReaderPart = { from: number; to: number };

/** وحدات النطاق بترتيبها — المقاطع كما هي، فالفجوة في نصيب المسار لا تُعرض. */
export function readerSequences(parts: readonly ReaderPart[]): number[] {
  const out: number[] = [];
  for (const p of parts) for (let s = p.from; s <= p.to; s++) out.push(s);
  return out;
}

/** «الحديث ٣ من الأربعون في الإيمان» — بالصيغ القائمة. */
export const readerTitle = (material: Material, sequence: number): string => unitText(material, sequence);

/**
 * ما يُجلب عند بلوغ موضع: النافذة من الموضع فصاعداً، بلا ما جُلب قبلُ.
 * فارغ = لا جلب.
 */
export function missingWindow(sequences: readonly number[], index: number, have: ReadonlySet<number>): number[] {
  return sequences.slice(Math.max(0, index), Math.max(0, index) + UNIT_WINDOW).filter((s) => !have.has(s));
}
