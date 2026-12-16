import { describe, expect, it } from "vitest";
import { bumpMark, countMarks, hadithBlocks, splitHadiths, splitHead } from "./opening";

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
    expect(countMarks(m)).toEqual(
      new Map([
        ["a", 2],
        ["b", 1],
      ]),
    );
    expect(countMarks(bumpMark(m, "a", -1)).get("a")).toBe(1);
    expect(bumpMark(["b"], "a", -1)).toEqual(["b"]);
  });

  it("**رأس الحديث ما بعد القوس في المفتاح**، مظلَّلاً في موضعه من النص (adr/0076)", () => {
    const text = "عن ابن عمر، أن رسول الله ﷺ قال: «الذي تفوته صلاة العصر كأنما وتر أهله».";
    expect(splitHead(text, "عن ابن عمر، أن رسول الله ﷺ قال: «الذي تفوته صلاة")).toEqual({
      before: "عن ابن عمر، أن رسول الله ﷺ قال: «",
      head: "الذي تفوته صلاة",
      after: " العصر كأنما وتر أهله».",
    });
  });

  it("**بلا قوس: آخر كلمتين من المفتاح**، وبلا مفتاح أو بمفتاحٍ لا يطابق النص: لا رأس", () => {
    const text = "عن ابن عباس، أن رفع الصوت بالذكر كان على عهد النبي ﷺ.";
    expect(splitHead(text, "عن ابن عباس، أن رفع الصوت بالذكر")?.head).toBe("الصوت بالذكر");
    expect(splitHead(text, null)).toBeNull();
    expect(splitHead(text, "عن أبي هريرة: «من أدرك")).toBeNull();
    // مفتاحٌ قُصّ في وسط كلمة: يُكمَل إلى آخرها.
    expect(splitHead("قال: «من أدرك من الصبح ركعة».", "قال: «من أدرك من الصب")?.head).toBe("من أدرك من الصبح");
  });
});
