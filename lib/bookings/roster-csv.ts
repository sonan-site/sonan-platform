import { cell } from "@/lib/csv/cell";
import type { Roster } from "./roster";

/**
 * كشف الموعد ملفاً — بديلٌ يوم الموعد إن تعطّلت المنصة (adr/0065)، وبرصد التسميع بعده (adr/0066).
 * الدور والمنفّذ للنوع بالترتيب وحده. وما لم يُرصد في مهلته يبقى فارغاً ليُعلَّم باليد.
 * BOM ليفتحه Excel عربياً.
 */
export function rosterCsv(roster: Pick<Roster, "lines" | "type">): string {
  const { lines, type } = roster;
  const head = [
    ...(type.queued ? ["الدور", "المنفّذ"] : []),
    "الاسم",
    "رقم التسجيل",
    "المسار",
    ...(type.rangeEnabled ? ["المقدار", "عدد الوحدات"] : []),
    ...(type.recitalEnabled ? ["المسمَّع", "وحداته", "رصده"] : ["الحضور"]),
  ];
  const rows = lines.map((l) =>
    [
      ...(type.queued ? [l.queue, l.executor] : []),
      l.name,
      l.registrationNo,
      l.trackChanged ? `${l.track} (تغيّر بعد الحجز)` : l.track,
      ...(type.rangeEnabled ? [l.range, l.units] : []),
      ...(type.recitalEnabled
        ? [l.status === "pending" ? "" : l.resultText, l.status === "recited" ? l.recitedUnits : "", l.recorders]
        : [""]),
    ]
      .map(cell)
      .join(","),
  );
  return "﻿" + [head.map(cell).join(","), ...rows].join("\r\n") + "\r\n";
}
