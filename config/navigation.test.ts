import { describe, expect, it } from "vitest";
import type { PermissionCode } from "./permissions";
import { listNavigation, soleWorkScreen, splitForBottomBar, visibleNavigation, type Viewer } from "./navigation";

const keys = (viewer: Viewer) => visibleNavigation(viewer).map((i) => i.key);
const perms = (...codes: PermissionCode[]) => new Set<PermissionCode>(codes);

const ADMIN_CODES = perms("users.read", "programs.read", "roles.read", "audit.read");

describe("التنقّل بحسب من يدخل", () => {
  it("**المدير بلا مشاركة لا يرى «رحلتي»** — مدخلٌ لا يخصّه", () => {
    expect(keys({ granted: ADMIN_CODES, isParticipant: false })).toEqual([
      "dashboard",
      "team",
      "participants",
      "programs",
      "voices",
      "notifications",
      "audit",
      "account",
    ]);
  });

  it("المشارك بلا صلاحية يرى لوحته ورحلته فقط", () => {
    expect(keys({ granted: perms(), isParticipant: true })).toEqual(["dashboard", "journey", "voices", "notifications", "account"]);
  });

  it("**وفي وضع الطالب «رحلتي» وحدها** — لا لوحة متابعة (ملاحظات الجوال ب١)", () => {
    expect(listNavigation(visibleNavigation({ granted: perms(), isParticipant: true, mode: "participant" })).map((i) => i.key)).toEqual(["journey"]);
  });

  it("الموظف المشارك في برنامج يرى ما تسمح به صلاحياته ورحلته", () => {
    expect(keys({ granted: perms("programs.read"), isParticipant: true })).toEqual([
      "dashboard",
      "programs",
      "journey",
      "voices",
      "notifications",
      "account",
    ]);
  });

  it("الحساب الجديد بلا صلاحية ولا مشاركة يرى لوحته فقط", () => {
    expect(keys({ granted: perms(), isParticipant: false })).toEqual(["dashboard", "voices", "notifications", "account"]);
  });
});

describe("وضع الجلسة يحكم ما يُعرض", () => {
  it("**وضع المشارك لا شاشات عمل فيه** — ولو كان صاحبه مديراً", () => {
    expect(keys({ granted: ADMIN_CODES, isParticipant: true, mode: "participant" })).toEqual(["journey", "voices", "notifications", "account"]);
  });

  it("**ووضع الإدارة لا «رحلتي» فيه** — ولو كان صاحبه مشاركاً", () => {
    const shown = keys({ granted: ADMIN_CODES, isParticipant: true, mode: "staff" });
    expect(shown).toContain("team");
    expect(shown).not.toContain("journey");
  });

  it("**«صوتك»:** الصندوق لحامل صلاحيته في وضع الإدارة، وزرّ الطالب في رأسه لا في قائمته (adr/0054)", () => {
    expect(keys({ granted: perms("voices.manage"), isParticipant: false, mode: "staff" })).toContain("inbox");
    expect(keys({ granted: perms("voices.manage"), isParticipant: true, mode: "participant" })).not.toContain("inbox");
    expect(keys({ granted: perms(), isParticipant: true, mode: "staff" })).not.toContain("inbox");
    expect(listNavigation(visibleNavigation({ granted: perms(), isParticipant: true, mode: "participant" })).map((i) => i.key)).not.toContain("voices");
    expect(listNavigation(visibleNavigation({ granted: perms(), isParticipant: true, mode: "participant" })).map((i) => i.key)).not.toContain("notifications");
  });

  it("وبلا وضعٍ يُعرض ما تسمح به الصلاحيات كما كان", () => {
    expect(keys({ granted: ADMIN_CODES, isParticipant: true })).toContain("journey");
  });
});

describe("الفريق قسمٌ واحد لعملين", () => {
  it("**من يقرأ الأدوار وحدها يراه** — القسم يجمع الأشخاص والأدوار", () => {
    expect(keys({ granted: perms("roles.read"), isParticipant: false })).toContain("team");
  });

  it("ومن لا يقرأ أيّهما لا يراه", () => {
    expect(keys({ granted: perms("programs.read"), isParticipant: false })).not.toContain("team");
  });
});

describe("«حسابي» في الرأس وحده", () => {
  const visible = visibleNavigation({ granted: ADMIN_CODES, isParticipant: false });

  it("**لا يُكرَّر في القائمة ولا في الشريط السفلي** — الرأس يحمله على كل شاشة", () => {
    expect(listNavigation(visible).map((i) => i.key)).not.toContain("account");
  });

  it("ويبقى مدخلاً مسجَّلاً برابطه — فلكل صفحة مدخل", () => {
    expect(visible.find((i) => i.key === "account")?.href).toBe("/account");
  });
});

describe("صاحب الدور يصل إلى عمله (adr/0072)", () => {
  it("**«التسميع» في الوضعين لحامل صلاحيته**", () => {
    expect(keys({ granted: perms("bookings.recite"), isParticipant: true, mode: "participant" })).toContain("recite");
    expect(keys({ granted: perms("bookings.recite"), isParticipant: false, mode: "staff" })).toContain("recite");
    expect(keys({ granted: perms(), isParticipant: true, mode: "participant" })).not.toContain("recite");
  });

  it("**صاحب الشاشة الواحدة يدخلها مباشرة:** المسمّع إلى «التسميع» والمحكّم إلى «التحكيم»", () => {
    expect(soleWorkScreen({ granted: perms("bookings.recite"), isParticipant: false })).toBe("/recite");
    expect(soleWorkScreen({ granted: perms("exams.judge"), isParticipant: false })).toBe("/judge");
  });

  it("ومن له أكثر من شاشة فاللوحة وجهته", () => {
    expect(soleWorkScreen({ granted: perms("bookings.recite", "exams.judge"), isParticipant: false })).toBeNull();
    expect(soleWorkScreen({ granted: ADMIN_CODES, isParticipant: true })).toBeNull();
    expect(soleWorkScreen({ granted: perms(), isParticipant: true })).toBeNull();
  });

  it("**«التسميع» و«التحكيم» تبويبان ظاهران على الجوال** — لا تحت «المزيد»", () => {
    const reciter = splitForBottomBar(listNavigation(visibleNavigation({ granted: perms("bookings.recite"), isParticipant: false, mode: "staff" })));
    expect(reciter.tabs.map((i) => i.key)).toContain("recite");
    expect(reciter.more.map((i) => i.key)).not.toContain("recite");
    const judge = splitForBottomBar(listNavigation(visibleNavigation({ granted: perms("exams.judge"), isParticipant: false, mode: "staff" })));
    expect(judge.tabs.map((i) => i.key)).toContain("judge");
  });
});
