import "server-only";
import type { createClient } from "@/lib/db/server";
import { countPhrase } from "@/lib/programs/material";
import { dutyText } from "./recital";
import { loadSlotMaterial } from "./slot-material";

type Db = Awaited<ReturnType<typeof createClient>>;

export type DutyLine = {
  day: number;
  units: number;
  text: string;
  /** الرصد الذي يغطّيه إن رُصد، وأهو من هذا الحجز أم من موعدٍ سابق. */
  recitalId: string | null;
  thisBooking: boolean;
};

export type SheetRecord = {
  id: string;
  fromDay: number;
  toDay: number;
  units: number;
  unitsText: string;
  recorder: string | null;
  recordedAt: string;
  planChanged: boolean;
};

export type BookingSheet = { duties: DutyLine[]; records: SheetRecord[] };

/**
 * ورقة رصد حجزٍ (adr/0066): واجبات خطة صاحبه الحالية بمقاديرها وما رُصد منها، وسطور رصد هذا الحجز.
 * للمسمّع المعيَّن والإدارة — والدوال تحرس. `null` إن تعذّر.
 */
export async function loadBookingSheet(
  db: Db,
  slotId: string,
  bookingId: string,
): Promise<BookingSheet | null> {
  const [dutiesResult, recitalsResult, slotMaterial] = await Promise.all([
    db.rpc("fn_booking_duties", { p_booking_id: bookingId }),
    db.rpc("fn_slot_recitals", { p_slot_id: slotId }),
    loadSlotMaterial(db, slotId),
  ]);
  if (dutiesResult.error || recitalsResult.error || !slotMaterial) return null;
  const { material, shares } = slotMaterial;

  const duties = (dutiesResult.data ?? []).map((d) => ({
    day: d.day_number,
    units: d.units,
    text: dutyText(material, shares.get(d.track_id) ?? null, d.ord_from, d.ord_to),
    recitalId: d.recital_id,
    thisBooking: d.this_booking === true,
  }));
  const records = (recitalsResult.data ?? [])
    .filter((r) => r.booking_id === bookingId)
    .map((r) => ({
      id: r.recital_id,
      fromDay: r.from_day,
      toDay: r.to_day,
      units: r.units,
      unitsText: r.units === 0 ? "بلا مادة" : countPhrase(material, r.units),
      recorder: r.recorder_name,
      recordedAt: r.recorded_at,
      planChanged: r.plan_changed,
    }));
  return { duties, records };
}
