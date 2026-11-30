import { ordinalOf, ordinalSpan, trackSize, unitAt, type TrackShare } from "@/lib/plans/engine";
import { countPhrase, rangeText, unitText, type Material } from "@/lib/programs/material";

/**
 * مقدار الحجز (adr/0065) — يُخزَّن بالرقم المتصل ويُعرض بنصّ المادة، والعدد برتبة المسار:
 * نطاقٌ يعبر فجوة مسارٍ غير متصل لا تُحسب فجوته، ويُعرض مقطعاً مقطعاً.
 */

/** وحدات مسار المشارك بترتيبها فيه — لقائمتَي «من» و«إلى». */
export function unitOptions(material: Material, share: TrackShare): { sequence: number; label: string }[] {
  const out: { sequence: number; label: string }[] = [];
  const size = trackSize(share);
  for (let ord = 1; ord <= size; ord++) {
    const sequence = unitAt(share, ord);
    if (sequence !== null) out.push({ sequence, label: unitText(material, sequence) });
  }
  return out;
}

/** عدد وحدات المقدار برتبتهما في المسار، أو `null` إن خرج طرفٌ عنه أو انعكس. */
export function rangeUnits(share: TrackShare, from: number, to: number): number | null {
  const a = ordinalOf(share, from);
  const b = ordinalOf(share, to);
  if (a === null || b === null || a > b) return null;
  return b - a + 1;
}

/** نصّ المقدار: مقطعٌ واحد بنصّه، والعابر فجوةً مقاطعُ بينها «ثم». */
export function bookingRangeText(material: Material, share: TrackShare | null, from: number, to: number): string {
  const a = share ? ordinalOf(share, from) : null;
  const b = share ? ordinalOf(share, to) : null;
  if (!share || a === null || b === null || a > b) return rangeText(material, from, to);
  const parts = ordinalSpan(share, a, b);
  if (parts.length <= 1) return rangeText(material, from, to);
  return `${parts.map((p) => rangeText(material, p.from, p.to)).join("، ثم ")} — ${countPhrase(material, b - a + 1)}`;
}
