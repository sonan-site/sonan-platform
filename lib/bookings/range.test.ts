import { describe, expect, it } from "vitest";
import type { TrackShare } from "@/lib/plans/engine";
import { withStarts, type Material } from "@/lib/programs/material";
import { bookingRangeText, rangeUnits, unitOptions } from "./range";

const material: Material = {
  forms: { sectionLabel: "باب", singular: "الحديث", one: "حديث واحد", two: "حديثان", few: "أحاديث", many: "حديثاً" },
  sections: withStarts([
    { id: "s1", name: "الإيمان", unit_count: 20 },
    { id: "s2", name: "الطهارة", unit_count: 20 },
  ]),
};

/** نصيبٌ غير متصل: ١–١٠ ثم ٢١–٢٥. */
const share: TrackShare = {
  id: "t",
  name: "أ",
  ranges: [
    { from: 21, to: 25, sortOrder: 1 },
    { from: 1, to: 10, sortOrder: 0 },
  ],
};

describe("مقدار الحجز", () => {
  it("قائمة الوحدات بترتيب المسار وبنصّ المادة", () => {
    const options = unitOptions(material, share);
    expect(options).toHaveLength(15);
    expect(options[0]).toEqual({ sequence: 1, label: "الحديث 1 من باب الإيمان" });
    expect(options[10]).toEqual({ sequence: 21, label: "الحديث 1 من باب الطهارة" });
  });

  it("العدد برتبة المسار لا بفرق الرقمين", () => {
    expect(rangeUnits(share, 9, 22)).toBe(4);
    expect(rangeUnits(share, 3, 3)).toBe(1);
    expect(rangeUnits(share, 15, 22)).toBeNull();
    expect(rangeUnits(share, 22, 9)).toBeNull();
  });

  it("النصّ: مقطعٌ واحد كما هو، والعابر فجوةً مقاطع", () => {
    expect(bookingRangeText(material, share, 1, 3)).toBe("من الحديث 1 إلى 3 من باب الإيمان (3 أحاديث)");
    expect(bookingRangeText(material, share, 9, 22)).toBe(
      "من الحديث 9 إلى 10 من باب الإيمان (حديثان)، ثم من الحديث 1 إلى 2 من باب الطهارة (حديثان) — 4 أحاديث",
    );
  });
});
