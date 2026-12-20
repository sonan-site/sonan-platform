import { toDateInput, toDate } from "@/lib/format";

/**
 * مواعيد نوع الحجز مقسومةً بالأيام ثم بالفترات — لا قائمةً واحدة (ق-٢٧).
 * اليوم يوم الرياض، والفترة مواعيدُ متتابعة لا يفصلها توقّفٌ طويل (صلاةٌ أو استراحة).
 */

/** فجوةٌ بين نهاية موعدٍ وبدء تاليه تبدأ فترةً جديدة — ما دونها تتابعٌ أو فاصلٌ قصير. */
export const PERIOD_GAP_MINUTES = 20;

/** المقاعد الباقية التي تُعدّ «قليلة» فتُنبَّه. */
export const FEW_SEATS = 2;

export type DaySlot = { id: string; startsAt: string; duration: number; seatsLeft: number; open: boolean; mine: boolean };

export type SlotDay<S extends DaySlot> = {
  /** يوم الرياض: YYYY-MM-DD. */
  key: string;
  startsAt: string;
  periods: S[][];
  /** المقاعد الباقية في مواعيده المفتوحة. */
  seatsLeft: number;
  /** فيه موعدٌ مفتوحٌ فيه مقعد. */
  bookable: boolean;
};

const MINUTE = 60_000;

export function slotDays<S extends DaySlot>(slots: readonly S[]): SlotDay<S>[] {
  const sorted = [...slots].sort((a, b) => toDate(a.startsAt).getTime() - toDate(b.startsAt).getTime());
  const days: SlotDay<S>[] = [];
  let prevEnd = 0;
  for (const s of sorted) {
    const key = toDateInput(s.startsAt);
    const start = toDate(s.startsAt).getTime();
    let day = days.at(-1);
    if (!day || day.key !== key) {
      day = { key, startsAt: s.startsAt, periods: [[]], seatsLeft: 0, bookable: false };
      days.push(day);
    } else if (start - prevEnd >= PERIOD_GAP_MINUTES * MINUTE) {
      day.periods.push([]);
    }
    day.periods.at(-1)!.push(s);
    if (s.open) day.seatsLeft += s.seatsLeft;
    if (s.open && s.seatsLeft > 0 && !s.mine) day.bookable = true;
    prevEnd = start + s.duration * MINUTE;
  }
  return days;
}

/** اليوم المفتوح أولاً: يومٌ فيه حجزُ المشارك، وإلا أول يومٍ يُحجز، وإلا أول يوم. */
export function firstOpenDay<S extends DaySlot>(days: readonly SlotDay<S>[]): string | null {
  return (days.find((d) => d.periods.some((p) => p.some((s) => s.mine))) ?? days.find((d) => d.bookable) ?? days[0])?.key ?? null;
}
