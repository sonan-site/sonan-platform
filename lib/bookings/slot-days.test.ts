import { describe, expect, it } from "vitest";
import { firstOpenDay, slotDays, type DaySlot } from "./slot-days";

const TIMES = ["16:00", "16:15", "16:30", "16:45", "17:00", "17:15", "18:06", "18:21", "18:36", "18:51", "19:36", "19:51", "20:06", "20:21", "20:36", "20:51"];
const slot = (day: string, t: string, extra: Partial<DaySlot> = {}): DaySlot => ({
  id: `${day}-${t}`,
  startsAt: new Date(`${day}T${t}:00+03:00`).toISOString(),
  duration: 15,
  seatsLeft: 6,
  open: true,
  mine: false,
  ...extra,
});

describe("المواعيد بالأيام والفترات (ق-٢٧)", () => {
  it("مواعيد النهائي: ثلاثة أيام، في كل يوم ثلاث فترات (٦ · ٤ · ٦)، مرتّبةً ولو جاءت مبعثرة", () => {
    const all = ["2027-01-26", "2027-01-24", "2027-01-25"].flatMap((d) => TIMES.map((t) => slot(d, t))).reverse();
    const days = slotDays(all);
    expect(days.map((d) => d.key)).toEqual(["2027-01-24", "2027-01-25", "2027-01-26"]);
    for (const d of days) {
      expect(d.periods.map((p) => p.length)).toEqual([6, 4, 6]);
      expect(d.seatsLeft).toBe(96);
    }
    expect(days[0]!.periods[1]![0]!.id).toBe("2027-01-24-18:06");
  });

  it("اليوم بتوقيت الرياض: موعدٌ بعد منتصف ليل غرينتش يبقى في يومه", () => {
    const days = slotDays([slot("2027-01-24", "23:30"), slot("2027-01-25", "02:00")]);
    expect(days.map((d) => d.key)).toEqual(["2027-01-24", "2027-01-25"]);
  });

  it("المقاعد الباقية من المفتوح وحده، واليوم بلا مقعدٍ مفتوح لا يُحجز", () => {
    const [d] = slotDays([slot("2027-01-24", "16:00", { seatsLeft: 0 }), slot("2027-01-24", "16:15", { open: false })]);
    expect(d!.seatsLeft).toBe(0);
    expect(d!.bookable).toBe(false);
  });

  it("اليوم المفتوح أولاً: يوم حجز المشارك، وإلا أول يومٍ يُحجز", () => {
    const full = slot("2027-01-24", "16:00", { seatsLeft: 0 });
    const free = slot("2027-01-25", "16:00");
    expect(firstOpenDay(slotDays([full, free]))).toBe("2027-01-25");
    const mine = slot("2027-01-26", "16:00", { mine: true });
    expect(firstOpenDay(slotDays([full, free, mine]))).toBe("2027-01-26");
    expect(firstOpenDay(slotDays([full]))).toBe("2027-01-24");
    expect(firstOpenDay([])).toBeNull();
  });
});
