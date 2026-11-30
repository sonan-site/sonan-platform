import "server-only";
import type { createClient } from "@/lib/db/server";
import { now, riyadhMoment, toDate, toDateInput } from "@/lib/format";
import { countPhrase } from "@/lib/programs/material";
import { formatRegistrationNo } from "@/lib/programs/registration";
import { bookingRangeText } from "./range";
import { recitalStatus, recitalText, type RecitalSpan, type RecitalStatus } from "./recital";
import { loadSlotMaterial } from "./slot-material";

type Db = Awaited<ReturnType<typeof createClient>>;

export type RosterRecital = RecitalSpan & { id: string; recorder: string | null; planChanged: boolean };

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
  /** رصد التسميع (adr/0066): سطوره، ومجموع وحداته، وحاله ونصّه، ومن رصد. */
  recitals: RosterRecital[];
  recitedUnits: number;
  status: RecitalStatus;
  resultText: string;
  recorders: string;
};

export type Roster = {
  slot: { id: string; startsAt: string; duration: number; place: string; capacity: number; executors: number };
  type: { id: string; name: string; rangeEnabled: boolean; queued: boolean; recitalEnabled: boolean };
  lines: RosterLine[];
  /** حِمل كل منفّذٍ المخطَّط — للنوع بالترتيب. */
  load: { executor: number; people: number; units: number; unitsText: string }[];
  /** ما رصده كل راصد — بعد الجلسة. */
  byRecorder: { name: string; people: number; unitsText: string }[];
  /** المخطط مقابل المسمَّع للموعد كله. */
  totals: { planned: number; recited: number; plannedText: string; recitedText: string };
  /** هل بدأ يوم الموعد — فيُفتح رصد الإدارة وتصحيحها. */
  recitalOpen: boolean;
};

/**
 * كشف الموعد (adr/0065 · adr/0066) — للشاشة والتصدير معاً: الدور والمنفّذ من `fn_slot_roster`،
 * والرصد من `fn_slot_recitals`، والمقدار بنصّ المادة على مسار المشارك لحظة حجزه.
 * `null` إن لم يكن الموعد من البرنامج.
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

  const [typeResult, rosterResult, recitalsResult, slotMaterial] = await Promise.all([
    db
      .from("booking_types")
      .select("id, name, range_enabled, executors, reception, recital_enabled, recital_edit_hours")
      .eq("id", slot.type_id)
      .maybeSingle(),
    db.rpc("fn_slot_roster", { p_slot_id: slotId }),
    db.rpc("fn_slot_recitals", { p_slot_id: slotId }),
    loadSlotMaterial(db, slotId),
  ]);
  if (typeResult.error || rosterResult.error || recitalsResult.error || !slotMaterial) return "error";
  const type = typeResult.data;
  if (!type) return null;
  const rows = rosterResult.data ?? [];
  const { material, shares, registrationPrefix } = slotMaterial;
  const clock = now().getTime();
  const end = toDate(slot.starts_at).getTime() + slot.duration_minutes * 60_000;
  const closesAt = new Date(end + type.recital_edit_hours * 3_600_000).toISOString();

  const recitals = new Map<string, RosterRecital[]>();
  for (const r of recitalsResult.data ?? []) {
    const list = recitals.get(r.booking_id) ?? [];
    list.push({
      id: r.recital_id,
      fromDay: r.from_day,
      toDay: r.to_day,
      units: r.units,
      recorder: r.recorder_name,
      planChanged: r.plan_changed,
    });
    recitals.set(r.booking_id, list);
  }

  const executors = slot.executors ?? type.executors;
  const lines: RosterLine[] = rows.map((r) => {
    const mine = recitals.get(r.booking_id) ?? [];
    return {
      bookingId: r.booking_id,
      queue: r.queue,
      executor: r.executor,
      name: r.full_name,
      registrationNo: formatRegistrationNo(registrationPrefix, r.registration_no) ?? "—",
      track: r.track_name,
      trackChanged: r.track_changed,
      range:
        r.from_sequence !== null && r.to_sequence !== null
          ? bookingRangeText(material, shares.get(r.booked_track_id) ?? null, r.from_sequence, r.to_sequence)
          : null,
      units: r.unit_count,
      recitals: mine,
      recitedUnits: mine.reduce((sum, x) => sum + x.units, 0),
      status: recitalStatus(mine, closesAt, clock),
      resultText: recitalText(material, mine, closesAt, clock),
      recorders: [...new Set(mine.map((x) => x.recorder ?? "—"))].join("، "),
    };
  });

  const phrase = (n: number) => (n === 0 ? "لا شيء" : countPhrase(material, n));
  const load = Array.from({ length: executors }, (_, i) => {
    const mine = lines.filter((l) => l.executor === i + 1);
    const units = mine.reduce((sum, l) => sum + (l.units ?? 0), 0);
    return { executor: i + 1, people: mine.length, units, unitsText: units === 0 ? "لا وحدات" : countPhrase(material, units) };
  });
  const recorders = new Map<string, { people: Set<string>; units: number }>();
  for (const [bookingId, list] of recitals) {
    for (const x of list) {
      const key = x.recorder ?? "—";
      const acc = recorders.get(key) ?? { people: new Set<string>(), units: 0 };
      acc.people.add(bookingId);
      acc.units += x.units;
      recorders.set(key, acc);
    }
  }
  const planned = lines.reduce((sum, l) => sum + (l.units ?? 0), 0);
  const recited = lines.reduce((sum, l) => sum + l.recitedUnits, 0);

  return {
    slot: {
      id: slot.id,
      startsAt: slot.starts_at,
      duration: slot.duration_minutes,
      place: slot.place,
      capacity: slot.capacity,
      executors,
    },
    type: {
      id: type.id,
      name: type.name,
      rangeEnabled: type.range_enabled,
      queued: type.reception === "queued",
      recitalEnabled: type.recital_enabled,
    },
    lines,
    load,
    byRecorder: [...recorders].map(([name, acc]) => ({ name, people: acc.people.size, unitsText: phrase(acc.units) })),
    totals: { planned, recited, plannedText: phrase(planned), recitedText: phrase(recited) },
    // يُفتح الرصد أول يوم الموعد بتوقيت الرياض — كـ`fn_recital_window`.
    recitalOpen: clock >= toDate(riyadhMoment(toDateInput(slot.starts_at), "00:00")).getTime(),
  };
}
