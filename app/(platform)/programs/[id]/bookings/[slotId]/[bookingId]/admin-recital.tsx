"use client";

import { RecitalSheet } from "@/components/shared/recital-sheet";
import type { DutyLine, SheetRecord } from "@/lib/bookings/duties";
import { adminRecordRecital, adminUndoRecital } from "../../actions";

/** ورقة الرصد بأفعال الإدارة — كل رصدٍ وحذفٍ بسببٍ في سجل التدقيق. */
export function AdminRecital({
  programId,
  slotId,
  bookingId,
  duties,
  records,
  canWrite,
}: {
  programId: string;
  slotId: string;
  bookingId: string;
  duties: DutyLine[];
  records: SheetRecord[];
  canWrite: boolean;
}) {
  return (
    <RecitalSheet
      duties={duties}
      records={records}
      canWrite={canWrite}
      needsReason
      onRecord={(from, to, reason) => adminRecordRecital(programId, slotId, bookingId, from, to, reason)}
      onUndo={(id, reason) => adminUndoRecital(programId, id, reason)}
    />
  );
}
