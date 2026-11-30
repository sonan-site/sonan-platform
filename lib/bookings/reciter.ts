import "server-only";
import { getSession } from "@/lib/auth/session";
import type { createClient } from "@/lib/db/server";
import { now } from "@/lib/format";
import { formatRegistrationNo } from "@/lib/programs/registration";
import { bookingRangeText } from "./range";
import { planVsDone, recitalStatus, recitalText, type RecitalSpan, type RecitalStatus } from "./recital";
import { loadSlotMaterial } from "./slot-material";

type Db = Awaited<ReturnType<typeof createClient>>;

/**
 * يدخل شاشة التسميع من يحمل `bookings.recite` بأي نطاق (adr/0066). وما بعد الدخول تحرسه دوال
 * القاعدة: الموعد موعدُه، وبرنامجه برنامجُ صلاحيته (`fn_slot_reciter_no`).
 */
export async function canRecite(): Promise<boolean> {
  const session = await getSession();
  return session.status === "active" && (session.permissions.get("bookings.recite")?.size ?? 0) > 0;
}

export type ReciterSlot = {
  slotId: string;
  typeName: string;
  startsAt: string;
  duration: number;
  place: string;
  queued: boolean;
  executorNo: number;
  booked: number;
  recited: number;
  /** نافذة رصد المسمّع: من أول يوم الموعد إلى انقضاء المهلة. */
  window: "before" | "open" | "closed";
  closesAt: string;
};

export type ReciterLine = {
  bookingId: string;
  queue: number;
  executor: number;
  mine: boolean;
  name: string;
  registrationNo: string;
  track: string;
  range: string | null;
  status: RecitalStatus;
  resultText: string;
  compare: string;
};

/** مواعيد المستدعي مسمّعاً بحال نافذة الرصد في كلٍّ. */
export async function loadReciterSlots(db: Db): Promise<ReciterSlot[] | null> {
  const { data, error } = await db.rpc("fn_reciter_slots");
  if (error) return null;
  const clock = now().getTime();
  return (data ?? []).map((s) => ({
    slotId: s.slot_id,
    typeName: s.type_name,
    startsAt: s.starts_at,
    duration: s.duration_minutes,
    place: s.place,
    queued: s.reception === "queued",
    executorNo: s.executor_no,
    booked: s.booked,
    recited: s.recited,
    window:
      clock < new Date(s.opens_at).getTime() ? "before" : clock < new Date(s.closes_at).getTime() ? "open" : "closed",
    closesAt: s.closes_at,
  }));
}

/** موعدٌ واحد من مواعيد المسمّع، أو `null` إن لم يكن موعده. */
export async function loadReciterSlot(db: Db, slotId: string): Promise<ReciterSlot | null> {
  return (await loadReciterSlots(db))?.find((s) => s.slotId === slotId) ?? null;
}

/** حاجزو موعدٍ للمسمّع بمقاديرهم ورصدهم — من في دوره أولاً إن كان بالترتيب. `null` إن لم يكن موعده. */
export async function loadReciterRoster(db: Db, slotId: string): Promise<{ slot: ReciterSlot; lines: ReciterLine[] } | null> {
  const slot = await loadReciterSlot(db, slotId);
  if (!slot) return null;

  const [rosterResult, recitalsResult, slotMaterial] = await Promise.all([
    db.rpc("fn_reciter_roster", { p_slot_id: slotId }),
    db.rpc("fn_slot_recitals", { p_slot_id: slotId }),
    loadSlotMaterial(db, slotId),
  ]);
  if (rosterResult.error || recitalsResult.error || !slotMaterial) return null;
  const { material, shares, registrationPrefix } = slotMaterial;
  const clock = now().getTime();

  const spans = new Map<string, RecitalSpan[]>();
  for (const r of recitalsResult.data ?? []) {
    const list = spans.get(r.booking_id) ?? [];
    list.push({ fromDay: r.from_day, toDay: r.to_day, units: r.units });
    spans.set(r.booking_id, list);
  }

  const lines = (rosterResult.data ?? []).map((r) => {
    const mine = spans.get(r.booking_id) ?? [];
    const done = mine.reduce((sum, x) => sum + x.units, 0);
    return {
      bookingId: r.booking_id,
      queue: r.queue,
      executor: r.executor,
      mine: r.mine,
      name: r.full_name,
      registrationNo: formatRegistrationNo(registrationPrefix, r.registration_no) ?? "—",
      track: r.track_name,
      range:
        r.from_sequence !== null && r.to_sequence !== null
          ? bookingRangeText(material, shares.get(r.booked_track_id) ?? null, r.from_sequence, r.to_sequence)
          : null,
      status: recitalStatus(mine, slot.closesAt, clock),
      resultText: recitalText(material, mine, slot.closesAt, clock),
      compare: planVsDone(material, r.unit_count, done),
    };
  });
  return { slot, lines };
}
