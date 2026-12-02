import { describe, expect, it } from "vitest";
import { missingWindow, readerSequences, toUnitText, UNIT_WINDOW } from "./unit-reader";

describe("عارض نصوص الوحدات", () => {
  it("وحدات المقاطع بترتيبها، والفجوة بين مقطعين لا تُعرض", () => {
    expect(readerSequences([{ from: 3, to: 5 }, { from: 9, to: 10 }])).toEqual([3, 4, 5, 9, 10]);
    expect(readerSequences([])).toEqual([]);
  });

  it("النافذة من الموضع فصاعداً، بلا ما جُلب", () => {
    const seq = Array.from({ length: 30 }, (_, i) => i + 1);
    expect(missingWindow(seq, 0, new Set())).toHaveLength(UNIT_WINDOW);
    expect(missingWindow(seq, 0, new Set(seq.slice(0, UNIT_WINDOW)))).toEqual([]);
    expect(missingWindow(seq, 25, new Set([26, 27]))).toEqual([28, 29, 30]);
  });

  it("أول الكلمات المكتوب يغلب، وإلا المشتقّ من النص الكامل", () => {
    expect(toUnitText({ sequence: 1, label: "إنما الأعمال", full_text: "عن عمر ﵁ قال", attribution: null }).opening).toBe(
      "إنما الأعمال",
    );
    expect(toUnitText({ sequence: 1, label: null, full_text: "عن عمر ﵁ قال", attribution: "عمر" })).toEqual({
      sequence: 1,
      opening: "عن عمر ﵁ قال",
      fullText: "عن عمر ﵁ قال",
      attribution: "عمر",
    });
  });
});
