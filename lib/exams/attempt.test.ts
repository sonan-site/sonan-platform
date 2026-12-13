import { describe, expect, it } from "vitest";
import { clockText, durationText, parseAttemptState } from "./attempt";

const latin = (n: number) => String(n);

describe("حالة المحاولة", () => {
  it("المفتوحة بورقتها كلها ووقتها الواحد (adr/0070)", () => {
    expect(
      parseAttemptState({
        status: "open",
        exam: "المرحلي",
        attempt_no: 1,
        index: 2,
        total: 20,
        answered: 1,
        seconds_left: 5941,
        seconds_total: 6000,
        questions: [
          { id: "q", text: "سؤال", type: "multiple", has_text: true, selected: ["o1"], options: [{ id: "o1", text: "أ" }] },
        ],
      }),
    ).toEqual({
      status: "open",
      exam: "المرحلي",
      attemptNo: 1,
      index: 2,
      total: 20,
      answered: 1,
      secondsLeft: 5941,
      secondsTotal: 6000,
      questions: [{ id: "q", text: "سؤال", type: "multiple", hasText: true, selected: ["o1"], options: [{ id: "o1", text: "أ" }] }],
    });
  });

  it("وردّ الجواب بلا ورقة يُقرأ، وبلا زمنٍ يبقى فارغاً لا صفراً", () => {
    expect(parseAttemptState({ status: "open", total: 3, answered: 2, seconds_left: null, seconds_total: null })).toMatchObject({
      questions: [],
      answered: 2,
      secondsLeft: null,
      secondsTotal: null,
    });
  });

  it("المسلَّمة بنتيجتها — والأرقام النصّية تُقرأ أرقاماً", () => {
    expect(
      parseAttemptState({ status: "submitted", exam: "م", attempt_no: 2, score: "16", max: "20", percent: "80.0", passed: true, pass_percentage: "80.00" }),
    ).toMatchObject({ status: "submitted", percent: 80, passed: true, passPercentage: 80 });
  });

  it("ورفض الخادم جواباً متأخراً يُحمل إلى الشاشة", () => {
    expect(parseAttemptState({ status: "submitted", exam: "م", late: true })).toMatchObject({ late: true });
    expect(parseAttemptState({ status: "submitted", exam: "م" })).not.toHaveProperty("late");
  });

  it("**وغير المتوقَّع يُرفض** لا يُعرض نصفه", () => {
    expect(() => parseAttemptState(null)).toThrow();
    expect(() => parseAttemptState({ status: "open" })).toThrow();
    expect(() => parseAttemptState({ status: "weird" })).toThrow();
    expect(() => parseAttemptState({ status: "open", total: 1, questions: [{ text: "بلا معرّف" }] })).toThrow();
  });
});

describe("نصوص الوقت", () => {
  it("العدّاد بالدقائق كاملةً ولو تجاوزت الساعة", () => {
    expect(clockText(6000, latin)).toBe("100:00");
    expect(clockText(65, latin)).toBe("1:05");
    expect(clockText(-3, latin)).toBe("0:00");
  });

  it("المدّة في التعليمات بصيغتها العربية", () => {
    expect(durationText(6000, latin)).toBe("100 دقيقة");
    expect(durationText(120, latin)).toBe("دقيقتان");
    expect(durationText(300, latin)).toBe("5 دقائق");
    expect(durationText(90, latin)).toBe("90 ثانية");
  });
});
