import { describe, expect, it } from "vitest";
import { forgottenHint, parseSheet, questionScore, roundPoints } from "./sheet";

const raw = {
  participant: { name: "محمد", registration_no: 7 },
  approved: false,
  total: "3.5",
  max: "4",
  questions: [
    {
      id: "q1",
      text: "س",
      answer: "ج",
      score: "2",
      evaluated: true,
      marked: ["c1"],
      criteria: [
        { id: "c1", label: "تردّد", value: "0.5" },
        { id: "c2", label: "إبدال", value: "3", archived: true },
      ],
    },
  ],
};

describe("ورقة المحكّم", () => {
  it("تُقرأ بأرقامها", () => {
    const s = parseSheet(raw);
    expect(s.participant).toEqual({ name: "محمد", registrationNo: 7 });
    expect(s.total).toBe(3.5);
    expect(s.questions[0]!.criteria[1]!.value).toBe(3);
  });

  it("**درجة السؤال كالقاعدة** — لا تنزل عن صفر", () => {
    const q = parseSheet(raw).questions[0]!;
    expect(questionScore(q)).toBe(1.5);
    expect(questionScore({ ...q, marked: ["c1", "c2"] })).toBe(0);
  });

  it("**المكرّر بعدد مراته والفتح بخصم نمطه** (adr/0073)", () => {
    const q = parseSheet({
      ...raw,
      questions: [{ ...raw.questions[0], score: "10", marked: ["c1", "c1"], opening_deduction: "1", opened: [1, 2], opening_words: "م" }],
    }).questions[0]!;
    expect(q.openingWords).toBe("م");
    expect(questionScore(q)).toBe(10 - 0.5 * 2 - 1 * 2);
    expect(questionScore({ ...q, openingDeduction: null })).toBe(9);
  });

  it("**«لم يحفظ» يصفّر السؤال** ولو كانت قيمته أقل من درجته (adr/0083)", () => {
    const q = parseSheet({
      ...raw,
      questions: [
        {
          ...raw.questions[0],
          score: "10",
          marked: ["c3"],
          criteria: [...raw.questions[0]!.criteria, { id: "c3", label: "لم يحفظ", value: "1", zeroes: true }],
        },
      ],
    }).questions[0]!;
    expect(q.criteria.map((c) => c.zeroes)).toEqual([false, false, true]);
    expect(questionScore(q)).toBe(0);
    expect(questionScore({ ...q, marked: ["c1"] })).toBe(9.5);
  });

  it("**«لم يحفظ» يخصم نصيب الحديث المنسي** في السؤال متعدد الأحاديث، ومفتاحه لا يُخصم معه (adr/0085)", () => {
    const q = parseSheet({
      ...raw,
      questions: [
        {
          ...raw.questions[0],
          score: "10",
          hadiths: 4,
          opening_deduction: "1",
          marked: ["c3"],
          criteria: [...raw.questions[0]!.criteria, { id: "c3", label: "لم يحفظ", value: "10", zeroes: true }],
        },
      ],
    }).questions[0]!;
    expect(questionScore(q)).toBe(7.5);
    expect(questionScore({ ...q, marked: ["c1", "c3", "c3"] })).toBe(4.5);
    expect(questionScore({ ...q, opened: [1] })).toBe(7.5);
    expect(questionScore({ ...q, opened: [1, 2] })).toBe(6.5);
    expect(questionScore({ ...q, marked: ["c3", "c3", "c3", "c3"] })).toBe(0);
    expect(roundPoints(questionScore({ ...q, hadiths: 3 }))).toBe(6.67);
    expect(forgottenHint(q)).toBe("−2.5 لكل حديث");
    expect(forgottenHint({ ...q, hadiths: 3 })).toBe("−3.33 لكل حديث");
    expect(forgottenHint({ ...q, hadiths: 1 })).toBe("السؤال صفر");
  });

  it("وغير المتوقَّع يُرفض", () => {
    expect(() => parseSheet(null)).toThrow();
    expect(() => parseSheet({ participant: {} })).toThrow();
  });
});
