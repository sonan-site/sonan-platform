import { describe, expect, it } from "vitest";
import { pickNudges, type BookableRow } from "./nudge";

const pickNudge = (...a: Parameters<typeof pickNudges>) => pickNudges(...a)[0] ?? null;

const NOW = Date.parse("2026-12-07T07:00:00Z");
const row = (over: Partial<BookableRow> = {}): BookableRow => ({
  type_id: "t1",
  type_name: "جلسات التسميع",
  quota: 2,
  used: 0,
  capacity: 35,
  booked: 0,
  closes_at: "2026-12-09T11:15:00Z",
  ...over,
});
const one = (rows: BookableRow[]) => [{ participantId: "p1", rows }];

describe("بطاقة المواعيد المفتوحة", () => {
  it("موعدٌ مفتوح لم يحجز فيه: تُعرض باسم النوع", () => {
    expect(pickNudge(one([row()]), NOW)).toEqual({
      participantId: "p1",
      typeId: "t1",
      typeName: "جلسات التسميع",
      closesAt: "2026-12-09T11:15:00Z",
    });
  });

  it("**حجز في النوع**: لا تُعرض ولو بقي له رصيد", () => {
    expect(pickNudge(one([row({ used: 1 }), row({ used: 1, closes_at: "2026-12-14T11:15:00Z" })]), NOW)).toBeNull();
  });

  it("**أُغلق الحجز** أو **اكتمل** الموعد: لا تُعرض", () => {
    expect(pickNudge(one([row({ closes_at: "2026-12-07T06:59:00Z" })]), NOW)).toBeNull();
    expect(pickNudge(one([row({ booked: 35 })]), NOW)).toBeNull();
  });

  it("موعدٌ ممتلئ وآخران مفتوحان: تُعرض، وإغلاقها أقربُ المفتوح", () => {
    const got = pickNudge(
      one([row({ booked: 35 }), row({ closes_at: "2026-12-14T11:15:00Z" }), row({ closes_at: "2026-12-16T11:15:00Z" })]),
      NOW,
    );
    expect(got?.closesAt).toBe("2026-12-14T11:15:00Z");
  });

  it("**كل المرشّحين بترتيبهم** — نوعٌ محجوزٌ فيه يُتخطّى", () => {
    const got = pickNudges(
      one([row(), row({ type_id: "t2", type_name: "الاختبار الحضوري", used: 1 }), row({ type_id: "t3", type_name: "المراجعة" })]),
      NOW,
    );
    expect(got.map((n) => n.typeId)).toEqual(["t1", "t3"]);
  });

  it("بلا صفوف: لا بطاقة", () => {
    expect(pickNudge(one([]), NOW)).toBeNull();
    expect(pickNudge([], NOW)).toBeNull();
  });
});
