import { describe, expect, it } from "vitest";
import { countStates, filterRoster, isInactive, isZero, rosterCsv, type GroupRosterRow } from "./roster";

const CLOCK = Date.parse("2026-12-20T12:00:00+03:00");
const DAY = 86_400_000;
const row = (over: Partial<GroupRosterRow>): GroupRosterRow => ({
  id: "x",
  name: "مشارك",
  phone: "+966500000001",
  registrationNo: "SN-1448-0001",
  trackId: "t1",
  trackName: "الأول",
  state: "unseen",
  lastActiveAt: new Date(CLOCK - DAY).toISOString(),
  doneDays: 3,
  ...over,
});

const rows = [
  row({ id: "a", name: "أحمد", state: "joined" }),
  row({ id: "b", name: "بدر", state: "declined", lastActiveAt: new Date(CLOCK - 8 * DAY).toISOString() }),
  row({ id: "c", name: "خالد", state: "unseen", lastActiveAt: null, doneDays: 0, trackId: "t2" }),
  row({ id: "d", name: "داود", state: "seen", lastActiveAt: null, doneDays: 5 }),
  row({ id: "e", name: "عمر", state: "clicked", phone: null }),
];
const all = { state: "all", engagement: "all", trackId: null, q: "" } as const;
const ids = (f: Partial<typeof all> | Record<string, unknown>) => filterRoster(rows, { ...all, ...f } as never, CLOCK).map((r) => r.id);

describe("قائمة فرز المجموعة (adr/0071)", () => {
  it("**«لم يدخل» كل من سوى «دخل»** — الفرز الأول الذي طلبه الراعي", () => {
    expect(ids({ state: "not_joined" })).toEqual(["b", "c", "d", "e"]);
    expect(ids({ state: "joined" })).toEqual(["a"]);
  });

  it("غير متفاعل: لم يفتح آخر 7 أيام — ومن لا فتح له أصلاً", () => {
    expect(isInactive(rows[0]!, CLOCK)).toBe(false);
    expect(ids({ engagement: "inactive" })).toEqual(["b", "c", "d"]);
  });

  it("صفر تفاعل: لا فتح ولا يوم مُتمّ", () => {
    expect(isZero(rows[2]!)).toBe(true);
    expect(isZero(rows[3]!)).toBe(false);
    expect(ids({ engagement: "zero" })).toEqual(["c"]);
  });

  it("المسار والبحث بالاسم أو الجوال أو الرقم", () => {
    expect(ids({ trackId: "t2" })).toEqual(["c"]);
    expect(ids({ q: "بدر" })).toEqual(["b"]);
    expect(ids({ q: "SN-1448" })).toHaveLength(5);
  });

  it("الأعداد: كل مشاركٍ في حالٍ واحد، ومجموعها عدد القائمة", () => {
    const c = countStates(rows);
    expect(c).toEqual({ joined: 1, declined: 1, clicked: 1, seen: 1, unseen: 1 });
    expect(Object.values(c).reduce((a, b) => a + b, 0)).toBe(rows.length);
  });

  it("CSV: BOM وتسميات الحال، والجوال بعلامة الاتجاه لا رقماً", () => {
    const csv = rosterCsv(rows.slice(1, 3), CLOCK, () => "تاريخ");
    expect(csv.startsWith("﻿الاسم,الجوال")).toBe(true);
    expect(csv).toContain("بدر,‎+966 50 000 0001,SN-1448-0001,الأول,قال لا,تاريخ,نعم,");
    expect(csv).toContain("خالد,‎+966 50 000 0001,SN-1448-0001,الأول,لم تظهر له,,نعم,نعم");
  });
});
