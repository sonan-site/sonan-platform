import { describe, expect, it } from "vitest";
import { counted, durationText, HOURS, SEATS } from "./words";

describe("أعداد الحجز", () => {
  it("المعدود يتبع العدد", () => {
    expect(counted(1, SEATS)).toBe("مقعدٌ واحد");
    expect(counted(2, SEATS)).toBe("مقعدان");
    expect(counted(3, SEATS)).toBe("3 مقاعد");
    expect(counted(11, SEATS)).toBe("11 مقعداً");
    expect(counted(100, SEATS)).toBe("100 مقعد");
    expect(counted(24, HOURS)).toBe("24 ساعة");
    expect(counted(2, HOURS)).toBe("ساعتين");
  });

  it("المدة", () => {
    expect(durationText(120)).toBe("ساعتان");
    expect(durationText(60)).toBe("ساعة");
    expect(durationText(180)).toBe("3 ساعات");
    expect(durationText(90)).toBe("90 دقيقة");
  });
});
