/**
 * بطاقة «مواعيد مفتوحة للحجز» العائمة (adr/0068): أيُّ نوعٍ تُعرض له؟
 *
 * من صفوف `fn_my_bookable` لمشاركاته: كل نوعٍ **لم يحجز فيه بعد** (بترتيبها)، وفيه موعدٌ يقدر على حجزه الآن —
 * لم يُغلق حجزه، وفيه مقعد، وله رصيد. فتختفي البطاقة وحدها إذا حجز أو أُغلق الحجز أو اكتملت المقاعد.
 * والمرشّحون كلهم لا أولهم: «إخفاء» في المتصفح، فالمُخفى يُتخطّى إلى ما بعده (المراجعة م٢).
 */
export type BookableRow = {
  type_id: string;
  type_name: string;
  quota: number | null;
  used: number;
  capacity: number;
  booked: number;
  closes_at: string;
};

export type BookingNudge = {
  participantId: string;
  typeId: string;
  typeName: string;
  /** أقرب إغلاقٍ بين مواعيده المفتوحة — «أقرب موعدٍ يُغلق حجزه…». */
  closesAt: string;
};

export function pickNudges(
  participations: readonly { participantId: string; rows: readonly BookableRow[] }[],
  clock: number,
): BookingNudge[] {
  const out: BookingNudge[] = [];
  for (const { participantId, rows } of participations) {
    const types = new Map<string, BookableRow[]>();
    for (const r of rows) types.set(r.type_id, [...(types.get(r.type_id) ?? []), r]);
    for (const [typeId, slots] of types) {
      // حجز فيه ولو موعداً: لا يُدعى إليه.
      if (slots.some((s) => s.used > 0)) continue;
      const open = slots
        .filter((s) => Date.parse(s.closes_at) > clock && s.booked < s.capacity && (s.quota === null || s.used < s.quota))
        .sort((a, b) => Date.parse(a.closes_at) - Date.parse(b.closes_at));
      const first = open[0];
      if (!first) continue;
      out.push({ participantId, typeId, typeName: first.type_name, closesAt: first.closes_at });
    }
  }
  return out;
}
