import { describe, expect, it } from "vitest";
import type { RosterLine } from "./roster";
import { rosterCsv } from "./roster-csv";

const line: RosterLine = {
  bookingId: "b",
  queue: 1,
  executor: 2,
  name: "=سالم",
  registrationNo: "S-12",
  track: "أ",
  trackChanged: false,
  range: "من الحديث 1 إلى 3 من باب الإيمان (3 أحاديث)",
  units: 3,
  recitals: [{ id: "r", fromDay: 1, toDay: 2, units: 3, recorder: "خالد", planChanged: false }],
  recitedUnits: 3,
  status: "recited",
  resultText: "الواجبات 1–2 (3 أحاديث)",
  recorders: "خالد",
};

const type = { id: "t", name: "جلسات التسميع", rangeEnabled: true, queued: true, recitalEnabled: true };

describe("كشف الموعد ملفاً", () => {
  it("بالترتيب والمقدار والرصد، والاسم الذي يبدأ بصيغةٍ يُؤمَّن", () => {
    const csv = rosterCsv({ lines: [line], type });
    expect(csv.startsWith("﻿")).toBe(true);
    const [head, row] = csv.slice(1).trim().split("\r\n");
    expect(head).toBe("الدور,المنفّذ,الاسم,رقم التسجيل,المسار,المقدار,عدد الوحدات,المسمَّع,وحداته,رصده");
    expect(row).toBe("1,2,'=سالم,S-12,أ,من الحديث 1 إلى 3 من باب الإيمان (3 أحاديث),3,الواجبات 1–2 (3 أحاديث),3,خالد");
  });

  it("بالأسبقية يسقط الدور والمنفّذ، وبلا مقدارٍ ولا رصدٍ خانة حضور", () => {
    const [head] = rosterCsv({ lines: [line], type: { ...type, queued: false, rangeEnabled: false, recitalEnabled: false } })
      .slice(1)
      .split("\r\n");
    expect(head).toBe("الاسم,رقم التسجيل,المسار,الحضور");
  });

  it("ما لم يُرصد في مهلته يبقى فارغاً ليُعلَّم باليد", () => {
    const pending: RosterLine = { ...line, recitals: [], recitedUnits: 0, status: "pending", resultText: "لم يُرصد بعد", recorders: "" };
    const [, row] = rosterCsv({ lines: [pending], type: { ...type, rangeEnabled: false } }).slice(1).trim().split("\r\n");
    expect(row).toBe("1,2,'=سالم,S-12,أ,,,");
  });
});
