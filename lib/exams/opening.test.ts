import { describe, expect, it } from "vitest";
import { bumpMark, countMarks, hadithBlocks, splitHadiths, toggleOpened } from "./opening";

describe("الفتح بمفتاح الحديث (adr/0073)", () => {
  it("**الأحاديث كتلٌ بينها سطرٌ فارغ** ولو بمسافات أو CRLF", () => {
    expect(splitHadiths("أ\n\nب\r\n \r\nج\n")).toEqual(["أ", "ب", "ج"]);
    expect(splitHadiths("  ")).toEqual([]);
  });

  it("**المفتاح سطرٌ لكل حديث** بترتيبه، والناقص بلا مفتاح", () => {
    expect(hadithBlocks("أ\n\nب", "م١\nم٢")).toEqual([
      { index: 1, text: "أ", key: "م١" },
      { index: 2, text: "ب", key: "م٢" },
    ]);
    expect(hadithBlocks("أ\n\nب", null).map((b) => b.key)).toEqual([null, null]);
    expect(hadithBlocks("أ\n\nب", "م١").map((b) => b.key)).toEqual(["م١", null]);
  });

  it("**المكرّر يُعدّ مرات**، والإنقاص مرةً مرة", () => {
    const m = bumpMark(bumpMark(["b"], "a", 1), "a", 1);
    expect(countMarks(m)).toEqual(new Map([["a", 2], ["b", 1]]));
    expect(countMarks(bumpMark(m, "a", -1)).get("a")).toBe(1);
    expect(bumpMark(["b"], "a", -1)).toEqual(["b"]);
  });

  it("**الفتح يُقلب لكل حديثٍ وحده**", () => {
    expect(toggleOpened([1], 3)).toEqual([1, 3]);
    expect(toggleOpened([1, 3], 1)).toEqual([3]);
  });
});
