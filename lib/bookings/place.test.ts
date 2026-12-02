import { describe, expect, it } from "vitest";
import { splitPlace } from "./place";

describe("splitPlace", () => {
  it("نصٌّ بلا رابط يبقى كما هو", () => {
    expect(splitPlace("مقر جمعية سنن")).toEqual([{ kind: "text", text: "مقر جمعية سنن" }]);
  });

  it("رابط الخرائط يُعنون «الموقع على الخريطة»", () => {
    expect(splitPlace("مقر جمعية سنن — https://maps.app.goo.gl/DaVnnQpwNwhiLJrNA")).toEqual([
      { kind: "text", text: "مقر جمعية سنن — " },
      { kind: "link", href: "https://maps.app.goo.gl/DaVnnQpwNwhiLJrNA", label: "الموقع على الخريطة" },
    ]);
  });

  it("رابطٌ آخر يُعرض بنصّه، وتُفصل عنه علامة الترقيم بعده", () => {
    expect(splitPlace("عن بعد: https://meet.example.com/abc، ثم")).toEqual([
      { kind: "text", text: "عن بعد: " },
      { kind: "link", href: "https://meet.example.com/abc", label: "https://meet.example.com/abc" },
      { kind: "text", text: "، ثم" },
    ]);
  });

  it("لا يُقبل غير http/https", () => {
    expect(splitPlace("javascript:alert(1)")).toEqual([{ kind: "text", text: "javascript:alert(1)" }]);
  });
});
