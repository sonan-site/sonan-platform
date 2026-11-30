import { formatDateBoth, formatNumber, formatTime, toTimeInput } from "@/lib/format";

/**
 * العدد مع معدوده في نصوص الحجز (adr/0065): «مقعدٌ واحد» · «مقعدان» · «٣ مقاعد» · «١١ مقعداً».
 * على قاعدة `countPhrase` في المادة، لمعدوداتٍ ثابتة لا يعرّفها المُعِدّ.
 */
export type Forms = { one: string; two: string; few: string; many: string; hundred: string };

export function counted(n: number, f: Forms): string {
  if (n === 1) return f.one;
  if (n === 2) return f.two;
  const rest = n % 100;
  if (rest >= 3 && rest <= 10) return `${formatNumber(n)} ${f.few}`;
  if (rest >= 11 || n < 100) return `${formatNumber(n)} ${f.many}`;
  return `${formatNumber(n)} ${f.hundred}`;
}

export const SEATS: Forms = { one: "مقعدٌ واحد", two: "مقعدان", few: "مقاعد", many: "مقعداً", hundred: "مقعد" };
export const PEOPLE: Forms = { one: "مشاركٌ واحد", two: "مشاركان", few: "مشاركين", many: "مشاركاً", hundred: "مشارك" };
export const HOURS: Forms = { one: "ساعة", two: "ساعتين", few: "ساعات", many: "ساعة", hundred: "ساعة" };
export const EXECUTORS: Forms = { one: "منفّذٌ واحد", two: "منفّذان", few: "منفّذين", many: "منفّذاً", hundred: "منفّذ" };

/** مدة الموعد: «ساعة» · «ساعتان» · «٣ ساعات» · «٩٠ دقيقة». */
export function durationText(minutes: number): string {
  if (minutes % 60 !== 0) return `${formatNumber(minutes)} دقيقة`;
  const h = minutes / 60;
  if (h === 1) return "ساعة";
  if (h === 2) return "ساعتان";
  return counted(h, HOURS);
}

/** الموعد بلا وقت يومٌ كامل (adr/0066): يبدأ منتصف ليل الرياض ومدته ١٤٤٠ دقيقة. */
export const WHOLE_DAY_MINUTES = 1440;

export function isWholeDay(startsAt: string, duration: number): boolean {
  return duration === WHOLE_DAY_MINUTES && toTimeInput(startsAt) === "00:00";
}

/** وقت الموعد للعرض: «اليوم بالتقويمين — الوقت · المدة»، أو اليوم وحده للموعد بلا وقت. */
export function slotWhen(startsAt: string, duration: number): string {
  if (isWholeDay(startsAt, duration)) return `${formatDateBoth(startsAt)} — طوال اليوم`;
  return `${formatDateBoth(startsAt)} — ${formatTime(startsAt)} · ${durationText(duration)}`;
}
