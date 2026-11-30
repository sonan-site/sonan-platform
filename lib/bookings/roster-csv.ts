import { cell } from "@/lib/csv/cell";
import type { RosterLine } from "./roster";

/** كشف الموعد ملفاً — بديلٌ يوم الموعد إن تعطّلت المنصة (adr/0065). BOM ليفتحه Excel عربياً. */
export function rosterCsv(lines: readonly RosterLine[], withRange: boolean): string {
  const head = ["الدور", "المنفّذ", "الاسم", "رقم التسجيل", "المسار", ...(withRange ? ["المقدار", "عدد الوحدات"] : []), "الحضور"];
  const rows = lines.map((l) =>
    [
      l.queue,
      l.executor,
      l.name,
      l.registrationNo,
      l.trackChanged ? `${l.track} (تغيّر بعد الحجز)` : l.track,
      ...(withRange ? [l.range, l.units] : []),
      "",
    ]
      .map(cell)
      .join(","),
  );
  return "﻿" + [head.map(cell).join(","), ...rows].join("\r\n") + "\r\n";
}
