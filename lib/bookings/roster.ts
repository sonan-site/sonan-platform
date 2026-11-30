import "server-only";
import type { createClient } from "@/lib/db/server";
import type { TrackShare } from "@/lib/plans/engine";
import { countPhrase, withStarts, type Material } from "@/lib/programs/material";
import { formatRegistrationNo } from "@/lib/programs/registration";
import { bookingRangeText } from "./range";

type Db = Awaited<ReturnType<typeof createClient>>;

export type RosterLine = {
  bookingId: string;
  queue: number;
  executor: number;
  name: string;
  registrationNo: string;
  track: string;
  trackChanged: boolean;
  range: string | null;
  units: number | null;
};

export type Roster = {
  slot: { id: string; startsAt: string; duration: number; place: string; capacity: number; executors: number };
  type: { id: string; name: string; rangeEnabled: boolean };
  lines: RosterLine[];
  /** مجموع الوحدات لكل منفّذ — حِمل كلٍّ منهم. */
  load: { executor: number; people: number; units: number; unitsText: string }[];
};

/**
 * كشف الموعد (adr/0065) — للشاشة والتصدير معاً: الدور والمنفّذ من `fn_slot_roster`، والمقدار بنصّ
 * المادة على مسار المشارك لحظة حجزه. `null` إن لم يكن الموعد من البرنامج.
 */
export async function loadRoster(db: Db, programId: string, slotId: string): Promise<Roster | "error" | null> {
  const { data: slot, error: slotError } = await db
    .from("booking_slots")
    .select("id, type_id, starts_at, duration_minutes, place, capacity, executors")
    .eq("id", slotId)
    .eq("program_id", programId)
    .is("deleted_at", null)
    .maybeSingle();
  if (slotError) return "error";
  if (!slot) return null;

  const [typeResult, rosterResult, programResult, sectionsResult] = await Promise.all([
    db.from("booking_types").select("id, name, range_enabled, executors").eq("id", slot.type_id).maybeSingle(),
    db.rpc("fn_slot_roster", { p_slot_id: slotId }),
    db
      .from("programs")
      .select("registration_prefix, section_label, unit_singular, unit_one, unit_two, unit_few, unit_many")
      .eq("id", programId)
      .maybeSingle(),
    db
      .from("material_sections")
      .select("id, name, unit_count")
      .eq("program_id", programId)
      .is("deleted_at", null)
      .order("sort_order")
      .order("created_at"),
  ]);
  if (typeResult.error || rosterResult.error || programResult.error || sectionsResult.error) return "error";
  const type = typeResult.data;
  const program = programResult.data;
  if (!type || !program) return null;
  const rows = rosterResult.data ?? [];

  const trackIds = [...new Set(rows.map((r) => r.booked_track_id).filter((x): x is string => !!x))];
  const shares = new Map<string, TrackShare>();
  if (trackIds.length > 0) {
    const { data: ranges, error } = await db
      .from("track_content_ranges")
      .select("track_id, from_sequence, to_sequence, sort_order")
      .in("track_id", trackIds)
      .is("deleted_at", null);
    if (error) return "error";
    for (const r of ranges ?? []) {
      const share = shares.get(r.track_id) ?? { id: r.track_id, name: "", ranges: [] };
      share.ranges.push({ from: r.from_sequence, to: r.to_sequence, sortOrder: r.sort_order });
      shares.set(r.track_id, share);
    }
  }
  const material: Material = {
    forms: {
      sectionLabel: program.section_label,
      singular: program.unit_singular,
      one: program.unit_one,
      two: program.unit_two,
      few: program.unit_few,
      many: program.unit_many,
    },
    sections: withStarts(sectionsResult.data ?? []),
  };

  const executors = slot.executors ?? type.executors;
  const lines: RosterLine[] = rows.map((r) => ({
    bookingId: r.booking_id,
    queue: r.queue,
    executor: r.executor,
    name: r.full_name,
    registrationNo: formatRegistrationNo(program.registration_prefix, r.registration_no) ?? "—",
    track: r.track_name,
    trackChanged: r.track_changed,
    range:
      r.from_sequence !== null && r.to_sequence !== null
        ? bookingRangeText(material, shares.get(r.booked_track_id) ?? null, r.from_sequence, r.to_sequence)
        : null,
    units: r.unit_count,
  }));
  const load = Array.from({ length: executors }, (_, i) => {
    const mine = lines.filter((l) => l.executor === i + 1);
    const units = mine.reduce((sum, l) => sum + (l.units ?? 0), 0);
    return { executor: i + 1, people: mine.length, units, unitsText: units === 0 ? "لا وحدات" : countPhrase(material, units) };
  });

  return {
    slot: {
      id: slot.id,
      startsAt: slot.starts_at,
      duration: slot.duration_minutes,
      place: slot.place,
      capacity: slot.capacity,
      executors,
    },
    type: { id: type.id, name: type.name, rangeEnabled: type.range_enabled },
    lines,
    load,
  };
}
