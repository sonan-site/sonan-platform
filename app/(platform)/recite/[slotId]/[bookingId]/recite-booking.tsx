"use client";

import { RecitalSheet } from "@/components/shared/recital-sheet";
import type { DutyLine, SheetRecord } from "@/lib/bookings/duties";
import { recordRecital, undoRecital } from "../../actions";

/** ورقة الرصد بأفعال المسمّع — بلا سبب، في المهلة وحدها. */
export function ReciteBooking({
  slotId,
  bookingId,
  duties,
  records,
  open,
}: {
  slotId: string;
  bookingId: string;
  duties: DutyLine[];
  records: SheetRecord[];
  open: boolean;
}) {
  return (
    <RecitalSheet
      duties={duties}
      records={records}
      canWrite={open}
      needsReason={false}
      onRecord={(from, to) => recordRecital(slotId, bookingId, from, to)}
      onUndo={(id) => undoRecital(slotId, bookingId, id)}
    />
  );
}
