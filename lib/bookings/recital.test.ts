import { describe, expect, it } from "vitest";
import type { TrackShare } from "@/lib/plans/engine";
import { withStarts, type Material } from "@/lib/programs/material";
import { daysText, dutyText, planVsDone, recitalStatus, recitalText } from "./recital";
import { isWholeDay } from "./words";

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

const closesAt = "2026-12-08T17:00:00.000Z";
const before = new Date("2026-12-07T18:00:00.000Z").getTime();
const after = new Date("2026-12-09T09:00:00.000Z").getTime();

describe("رصد التسميع بالواجبات", () => {
  it("المديات بأرقامها، والواجب الواحد بلفظه", () => {
    expect(daysText([{ fromDay: 9, toDay: 12 }, { fromDay: 1, toDay: 8 }])).toBe("الواجبات 1–8، 9–12");
    expect(daysText([{ fromDay: 3, toDay: 3 }])).toBe("الواجب 3");
  });

  it("«لم يسمّع» مشتقّ: بلا رصدٍ «لم يُرصد بعد» في المهلة، و«لم يسمّع» بعدها", () => {
    expect(recitalStatus([], closesAt, before)).toBe("pending");
    expect(recitalText(material, [], closesAt, before)).toBe("لم يُرصد بعد");
    expect(recitalText(material, [], closesAt, after)).toBe("لم يسمّع");
  });

  it("المرصود بعدد وحداته ولو بعد المهلة", () => {
    const spans = [{ fromDay: 1, toDay: 8, units: 24 }];
    expect(recitalText(material, spans, closesAt, after)).toBe("الواجبات 1–8 (24 حديثاً)");
  });

  it("مقدار الواجب من رتبتيه عبر فجوة المسار", () => {
    const gap = dutyText(material, share, 9, 12);
    expect(gap).toContain("، ثم ");
    expect(gap.endsWith("4 أحاديث")).toBe(true);
    expect(dutyText(material, share, 1, 3)).toBe("من الحديث 1 إلى 3 من باب الإيمان (3 أحاديث)");
    expect(dutyText(material, share, null, null)).toBe("بلا مادة");
    expect(dutyText(material, null, 1, 3)).toBe("بلا مادة");
  });

  it("المخطط مقابل المسمَّع", () => {
    expect(planVsDone(material, 20, 18)).toBe("المخطط 20 حديثاً — المسمَّع 18 حديثاً");
    expect(planVsDone(material, null, 0)).toBe("بلا مقدار مخطط — المسمَّع لا شيء");
  });

  it("الموعد بلا وقت: منتصف ليل الرياض ومدته يومٌ كامل", () => {
    expect(isWholeDay("2026-12-07T00:00:00+03:00", 1440)).toBe(true);
    expect(isWholeDay("2026-12-07T19:00:00+03:00", 1440)).toBe(false);
    expect(isWholeDay("2026-12-07T00:00:00+03:00", 120)).toBe(false);
  });
});
