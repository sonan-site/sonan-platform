import { describe, expect, it } from "vitest";
import { rosterCsv } from "./roster-csv";

const line = {
  bookingId: "b",
  queue: 1,
  executor: 2,
  name: "=سالم",
  registrationNo: "S-12",
  track: "أ",
  trackChanged: false,
  range: "من الحديث 1 إلى 3 من باب الإيمان (3 أحاديث)",
  units: 3,
};

describe("كشف الموعد ملفاً", () => {
  it("بالمقدار، والاسم الذي يبدأ بصيغةٍ يُؤمَّن", () => {
    const csv = rosterCsv([line], true);
    expect(csv.startsWith("﻿")).toBe(true);
    const [head, row] = csv.slice(1).trim().split("\r\n");
    expect(head).toBe("الدور,المنفّذ,الاسم,رقم التسجيل,المسار,المقدار,عدد الوحدات,الحضور");
    expect(row).toBe("1,2,'=سالم,S-12,أ,من الحديث 1 إلى 3 من باب الإيمان (3 أحاديث),3,");
  });

  it("بلا مقدار تسقط عموداه", () => {
    const [head] = rosterCsv([line], false).slice(1).split("\r\n");
    expect(head).toBe("الدور,المنفّذ,الاسم,رقم التسجيل,المسار,الحضور");
  });
});
