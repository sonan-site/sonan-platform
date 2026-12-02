import { describe, expect, it } from "vitest";
import {
  countPhrase,
  locateUnit,
  parseSectionLines,
  rangeText,
  samples,
  splitVerses,
  unitOpening,
  unitText,
  withStarts,
  type Material,
} from "./material";

/** مادة مسابقة ١٤٤٨ كما في ملفات المسارات: خمسة أبواب، كلٌّ يرقّم من ١. */
const sunan: Material = {
  forms: {
    sectionLabel: "باب",
    singular: "الحديث",
    one: "حديث واحد",
    two: "حديثان",
    few: "أحاديث",
    many: "حديثاً",
  },
  sections: withStarts([
    { id: "a", name: "الإيمان", unit_count: 47 },
    { id: "b", name: "الطهارة", unit_count: 44 },
    { id: "c", name: "الصلاة", unit_count: 48 },
    { id: "d", name: "الآداب", unit_count: 42 },
    { id: "e", name: "الأذكار", unit_count: 48 },
  ]),
};

const bare: Material = {
  forms: { sectionLabel: null, singular: null, one: null, two: null, few: null, many: null },
  sections: [],
};

describe("الترقيم المتّصل", () => {
  it("كل باب يبدأ بعد ما قبله", () => {
    expect(sunan.sections.map((s) => s.start)).toEqual([1, 48, 92, 140, 182]);
  });

  it("الرقم المتّصل ← الباب ورقمه فيه", () => {
    expect(locateUnit(sunan, 48)).toMatchObject({ section: { name: "الطهارة" }, index: 1 });
    expect(locateUnit(sunan, 229)).toMatchObject({ section: { name: "الأذكار" }, index: 48 });
    expect(locateUnit(sunan, 230)).toBeNull();
  });
});

describe("المعدود", () => {
  it.each([
    [1, "حديث واحد"],
    [2, "حديثان"],
    [3, "3 أحاديث"],
    [10, "10 أحاديث"],
    [11, "11 حديثاً"],
    [99, "99 حديثاً"],
    [100, "100 حديث"],
    [103, "103 أحاديث"],
    [111, "111 حديثاً"],
    [229, "229 حديثاً"],
  ])("%i ← %s", (n, text) => {
    expect(countPhrase(sunan, n)).toBe(text);
  });
});

describe("نصّ النطاق", () => {
  it("وحدة واحدة", () => {
    expect(unitText(sunan, 52)).toBe("الحديث 5 من باب الطهارة");
  });

  it("في باب واحد", () => {
    expect(rangeText(sunan, 1, 3)).toBe("من الحديث 1 إلى 3 من باب الإيمان (3 أحاديث)");
  });

  it("عابراً بابين — مثال القرار 0039", () => {
    expect(rangeText(sunan, 46, 49)).toBe(
      "من الحديث 46 من باب الإيمان إلى الحديث 2 من باب الطهارة (4 أحاديث)",
    );
  });

  it("بلا صيغ ولا أبواب ← الصيغة العامة", () => {
    expect(rangeText(bare, 3, 7)).toBe("من الوحدة 3 إلى 7 (5 وحدات)");
    expect(unitText(bare, 4)).toBe("الوحدة 4");
  });

  it("بلا اسم للقسم ← اسم الباب وحده", () => {
    const unnamed: Material = { ...sunan, forms: { ...sunan.forms, sectionLabel: null } };
    expect(unitText(unnamed, 48)).toBe("الحديث 1 من الطهارة");
  });

  it("الأمثلة تشمل العبور بين بابين", () => {
    expect(samples(sunan)).toContain(
      "من الحديث 46 من باب الإيمان إلى الحديث 2 من باب الطهارة (4 أحاديث)",
    );
  });
});

describe("لصق الأبواب", () => {
  it("بأي فاصل وبالأرقام العربية", () => {
    const parsed = parseSectionLines("الإيمان 47\nالطهارة، 44\nالصلاة\t48\n\n");
    expect(parsed).toEqual({
      ok: true,
      rows: [
        { name: "الإيمان", count: 47 },
        { name: "الطهارة", count: 44 },
        { name: "الصلاة", count: 48 },
      ],
    });
  });

  it("الرقم الأخير هو العدد — والاسم قد يحوي رقماً", () => {
    expect(parseSectionLines("الجزء 30 من القرآن 37")).toEqual({
      ok: true,
      rows: [{ name: "الجزء 30 من القرآن", count: 37 }],
    });
  });

  it("سطر بلا عدد، وعدد صفري، واسم مكرر", () => {
    const parsed = parseSectionLines("الإيمان\nالطهارة 0\nالصلاة 3\nالصلاة 4");
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.errors).toHaveLength(3);
  });
});

describe("أول الكلمات (adr/0067)", () => {
  const iman1 =
    "عَنْ عُمَرَ بْنَ الْخَطَّابِ ﵁ قَالَ: سَمِعْتُ رَسُولَ اللهِ ﷺ يَقُولُ: «إِنَّمَا الْأَعْمَالُ بِالنِّيَّاتِ»";

  it("**المكتوب يُعاد كما هو** ولو وُجد نصٌّ كامل", () => {
    expect(unitOpening("  إنما الأعمال بالنيات ", iman1)).toBe("إنما الأعمال بالنيات");
  });

  it("الفارغ يُشتقّ: ست كلمات، والرمز المنفرد في موضعه ولا يُعدّ", () => {
    expect(unitOpening(null, iman1)).toBe("عَنْ عُمَرَ بْنَ الْخَطَّابِ ﵁ قَالَ: سَمِعْتُ…");
  });

  it("الترقيم يُحذف من آخره، والقصير بلا «…»", () => {
    expect(unitOpening("", "قال: «")).toBe("قال");
    expect(unitOpening(null, "  إنما الأعمال بالنيات.  ")).toBe("إنما الأعمال بالنيات");
    expect(unitOpening(null, "أ ب ج د هـ و، ز")).toBe("أ ب ج د هـ و…");
  });

  it("بلا نصٍّ ولا مكتوب: لا شيء", () => {
    expect(unitOpening(null, null)).toBeNull();
    expect(unitOpening("  ", "   ")).toBeNull();
  });
});

describe("الآيات بين القوسين", () => {
  it("نصٌّ بلا أقواس قطعةٌ واحدة", () => {
    expect(splitVerses("إنما الأعمال")).toEqual([{ text: "إنما الأعمال", verse: false }]);
  });

  it("آيةٌ واحدة: القوسان مع ما حولهما، وما بينهما آية", () => {
    expect(splitVerses("قال تعالى: ﴿إِنَّا أَعْطَيْنَاكَ﴾ وقال")).toEqual([
      { text: "قال تعالى: ﴿", verse: false },
      { text: "إِنَّا أَعْطَيْنَاكَ", verse: true },
      { text: "﴾ وقال", verse: false },
    ]);
  });

  it("آيتان", () => {
    const parts = splitVerses("أ ﴿ب﴾ ج ﴿د﴾");
    expect(parts.filter((p) => p.verse).map((p) => p.text)).toEqual(["ب", "د"]);
    expect(parts.map((p) => p.text).join("")).toBe("أ ﴿ب﴾ ج ﴿د﴾");
  });

  it("القوس بلا مقابل نصٌّ عادي من موضعه", () => {
    expect(splitVerses("أ ﴿ب")).toEqual([{ text: "أ ﴿ب", verse: false }]);
    expect(splitVerses("أ﴾ ب")).toEqual([{ text: "أ﴾ ب", verse: false }]);
    expect(splitVerses("أ﴾ ﴿ب﴾").filter((p) => p.verse).map((p) => p.text)).toEqual(["ب"]);
  });

  it("نص الإيمان ٢ كما في الملف: آيةٌ واحدة ولا يضيع حرف", () => {
    const text =
      "فَقَالَ: «مَنْ لَمْ يَسْتَحْيِ» ثُمَّ تَلَا: ﴿ٱلَّذِينَ ءَامَنُوا۟ وَلَمْ يَلْبِسُوٓا۟ إِيمَٰنَهُم بِظُلْمٍ﴾ [الأنعام: 82]";
    const parts = splitVerses(text);
    expect(parts.filter((p) => p.verse)).toHaveLength(1);
    expect(parts.map((p) => p.text).join("")).toBe(text);
  });
});
