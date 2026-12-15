import { describe, expect, it } from "vitest";
import { doorMode, gateFor, isStaffPath, resolveMode } from "./mode";

describe("وضع الجلسة", () => {
  it("**من يجمع الصفتين: ما اختاره الباب يفوز**", () => {
    expect(resolveMode("staff", true, true)).toBe("staff");
    expect(resolveMode("participant", true, true)).toBe("participant");
  });

  it("**صاحب الدور بلا مشاركة إلى الإدارة أيّاً كان الباب** — المسمّع لا يُعرض عليه «أكمل تسجيلك» (adr/0072)", () => {
    expect(resolveMode("participant", true, false)).toBe("staff");
    expect(resolveMode(undefined, true, false)).toBe("staff");
  });

  it("**والمشارك بلا دور إلى المشاركة** — ولو بقي كوكي الإدارة على جهازٍ مشترك", () => {
    expect(resolveMode("staff", false, true)).toBe("participant");
  });

  it("وبلا كوكي: صاحب الدور إلى الإدارة وغيره إلى المشاركة", () => {
    expect(resolveMode(undefined, true, true)).toBe("staff");
    expect(resolveMode(undefined, false, false)).toBe("participant");
  });

  it("ومن لا دور له ولا مشاركة: ما اختاره الباب", () => {
    expect(resolveMode("staff", false, false)).toBe("staff");
  });

  it("وقيمةٌ غريبة كأنها لا شيء — لا يقف أحدٌ بلا تجربة", () => {
    expect(resolveMode("admin", true, true)).toBe("staff");
    expect(resolveMode("", false, false)).toBe("participant");
  });
});

describe("وضع الباب عند الدخول (adr/0072)", () => {
  it("**بوابة الإدارة تكتب الإدارة** ولو كان آخر وضعٍ المشاركة", () => {
    expect(doorMode("staff", "participant")).toBe("staff");
    expect(doorMode("staff", undefined)).toBe("staff");
  });

  it("**وبوابة المشاركين تكتب آخر وضعٍ كان فيه**", () => {
    expect(doorMode("participant", "staff")).toBe("staff");
    expect(doorMode("participant", "participant")).toBe("participant");
  });

  it("وبلا آخر وضع — جهازٌ جديد أو قيمةٌ غريبة — المشاركة", () => {
    expect(doorMode("participant", undefined)).toBe("participant");
    expect(doorMode("participant", "admin")).toBe("participant");
  });
});

describe("باب الوجهة", () => {
  it("**الوجهة الإدارية تُردّ إلى بوابة الإدارة**", () => {
    for (const path of ["/programs", "/team/roles", "/participants", "/settings", "/audit", "/stats"]) {
      expect(gateFor(path), path).toBe("/admin");
    }
  });

  it("وما سواها إلى بوابة المشاركين", () => {
    for (const path of ["/dashboard", "/journey/abc", "/account"]) {
      expect(gateFor(path), path).toBe("/sign-in");
    }
  });

  it("والتشابه في أول الاسم لا يكفي", () => {
    expect(isStaffPath("/participants")).toBe(true);
    expect(isStaffPath("/participants-guide")).toBe(false);
    expect(isStaffPath("/journey")).toBe(false);
  });
});
