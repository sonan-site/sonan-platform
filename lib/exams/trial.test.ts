import { describe, expect, it } from "vitest";
import { marksList, parseTrialState, parseTrialStats } from "./trial";

describe("التجريبي (adr/0073)", () => {
  it("**الحالة المفتوحة** بأسئلتها ومعلَّمها بتكراره", () => {
    const s = parseTrialState({
      status: "open",
      exam: "التجريبي",
      attempt_no: 2,
      max_attempts: 3,
      index: 1,
      closes_at: null,
      criteria: [{ id: "c1", label: "التردد", description: null }],
      questions: [
        { id: "q", text: "اقرأ", pattern: "ما بعده", answer: "أ\n\nب", opening_words: "م١\nم٢", marked: true, marks: { c1: 2 }, opened: [2], criteria: [] },
      ],
    });
    expect(s.status).toBe("open");
    if (s.status !== "open") return;
    expect(s.questions[0]).toMatchObject({ marks: ["c1", "c1"], opened: [2], openingWords: "م١\nم٢" });
  });

  it("**المسلَّمة نتيجةٌ بدرجتها ونسبتها** (adr/0076)، وغير المعروف يُرفض", () => {
    const s = parseTrialState({
      status: "submitted",
      exam: "ت",
      attempt_no: 1,
      max_attempts: 3,
      result: { total: 3, clean: 1, score: "18.75", max_score: 20, percent: 93.8, errors: [{ label: "التردد", count: "2" }] },
    });
    expect(s).toMatchObject({
      status: "submitted",
      result: { total: 3, clean: 1, score: 18.75, maxScore: 20, percent: 93.8, errors: [{ label: "التردد", count: 2 }] },
    });
    // لا معلَّم: لا نسبة، لا صفر.
    const none = parseTrialState({ status: "submitted", exam: "ت", attempt_no: 1, max_attempts: 3, result: { total: 3, percent: null } });
    expect(none).toMatchObject({ result: { score: 0, maxScore: 0, percent: null } });
    expect(() => parseTrialState({ status: "x" })).toThrow();
  });

  it("**«أحاديث تحتاج مراجعة»** بنصّها، وغيابها قائمةٌ فارغة (adr/0083)", () => {
    const s = parseTrialState({
      status: "submitted",
      exam: "ت",
      attempt_no: 1,
      max_attempts: 3,
      result: { total: 3, review: [{ text: "اقرأ", answer: "نص الحديث" }] },
    });
    expect(s).toMatchObject({ result: { review: [{ text: "اقرأ", answer: "نص الحديث" }] } });
    const none = parseTrialState({ status: "submitted", exam: "ت", attempt_no: 1, max_attempts: 3, result: { total: 3 } });
    expect(none).toMatchObject({ result: { review: [] } });
  });

  it("**التكرار لا يتجاوز ٢٠** ولا يقبل سالباً", () => {
    expect(marksList({ a: 25, b: -1 })).toHaveLength(20);
  });

  it("**الأرقام** مرتّبةً بعدد المحاولات", () => {
    expect(parseTrialStats({ by_attempts: { "3": 1, "1": 4 } }).byAttempts).toEqual([
      { attempts: 1, participants: 4 },
      { attempts: 3, participants: 1 },
    ]);
  });
});
