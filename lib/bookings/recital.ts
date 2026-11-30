import { formatNumber } from "@/lib/format";
import { unitAt, type TrackShare } from "@/lib/plans/engine";
import { countPhrase, type Material } from "@/lib/programs/material";
import { bookingRangeText } from "./range";

/**
 * رصد التسميع بالواجبات (adr/0066): كل رصدٍ مدى من واجبٍ إلى واجب من خطة المشارك، بعدد وحداته.
 * و«لم يسمّع» **مشتقٌّ لا مخزَّن**: حجزٌ في نوعٍ برصد، بلا رصدٍ حتى انقضاء المهلة.
 */

export type RecitalSpan = { fromDay: number; toDay: number; units: number };
export type RecitalStatus = "recited" | "pending" | "absent";

/** «الواجب ٣» · «الواجبات ١–٨» — والمديات مفصولةٌ بفاصلة. */
export function daysText(spans: readonly Pick<RecitalSpan, "fromDay" | "toDay">[]): string {
  const sorted = [...spans].sort((a, b) => a.fromDay - b.fromDay);
  const parts = sorted.map((s) => (s.fromDay === s.toDay ? formatNumber(s.fromDay) : `${formatNumber(s.fromDay)}–${formatNumber(s.toDay)}`));
  const single = sorted.length === 1 && sorted[0]!.fromDay === sorted[0]!.toDay;
  return `${single ? "الواجب" : "الواجبات"} ${parts.join("، ")}`;
}

/** حال الرصد: سمّع شيئاً، أو «لم يُرصد بعد» في المهلة، أو «لم يسمّع» بعدها. */
export function recitalStatus(spans: readonly RecitalSpan[], closesAt: string, nowMs: number): RecitalStatus {
  if (spans.length > 0) return "recited";
  return nowMs >= new Date(closesAt).getTime() ? "absent" : "pending";
}

/** نصّ الرصد للكشف والمشارك: «الواجبات ١–٨ (٢٤ حديثاً)»، أو «لم يُرصد بعد»، أو «لم يسمّع». */
export function recitalText(material: Material, spans: readonly RecitalSpan[], closesAt: string, nowMs: number): string {
  const status = recitalStatus(spans, closesAt, nowMs);
  if (status === "absent") return "لم يسمّع";
  if (status === "pending") return "لم يُرصد بعد";
  const units = spans.reduce((sum, s) => sum + s.units, 0);
  return units > 0 ? `${daysText(spans)} (${countPhrase(material, units)})` : daysText(spans);
}

/** مقدار الواجب بنصّ المادة من رتبتيه في المسار، أو «بلا مادة». */
export function dutyText(material: Material, share: TrackShare | null, ordFrom: number | null, ordTo: number | null): string {
  if (!share || ordFrom === null || ordTo === null) return "بلا مادة";
  const from = unitAt(share, ordFrom);
  const to = unitAt(share, ordTo);
  if (from === null || to === null) return "بلا مادة";
  return bookingRangeText(material, share, from, to);
}

/** المخطط مقابل المسمَّع بالوحدات: «المخطط ٢٠ حديثاً — المسمَّع ١٨». */
export function planVsDone(material: Material, planned: number | null, done: number): string {
  const p = planned === null || planned === 0 ? "بلا مقدار مخطط" : `المخطط ${countPhrase(material, planned)}`;
  return `${p} — المسمَّع ${done === 0 ? "لا شيء" : countPhrase(material, done)}`;
}
