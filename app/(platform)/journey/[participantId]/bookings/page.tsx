import { notFound } from "next/navigation";
import { ErrorState } from "@/components/shared/states";
import { getSession } from "@/lib/auth/session";
import { bookingRangeText, unitOptions } from "@/lib/bookings/range";
import { recitalStatus, recitalText, type RecitalSpan } from "@/lib/bookings/recital";
import { createClient } from "@/lib/db/server";
import { now, toDate } from "@/lib/format";
import type { TrackShare } from "@/lib/plans/engine";
import { withStarts, type Material } from "@/lib/programs/material";
import { MyBookingsView, type BookableType, type MyBooking } from "./bookings-view";

/**
 * مواعيد المشارك (adr/0065): ما يقدر على حجزه برصيده ومقاعده، وحجوزاته بدوره فيها،
 * ونتيجة تسميعه فيما مضى منها (adr/0066).
 */
export default async function MyBookings({ params }: { params: Promise<{ participantId: string }> }) {
  const { participantId } = await params;
  const session = await getSession();
  if (session.status !== "active") return <ErrorState title="غير مصرَّح" body="سجّل الدخول لترى مواعيدك." />;

  const db = await createClient();
  const { data: participant, error } = await db
    .from("participants")
    .select(
      "id, track_id, programs!inner(id, name, section_label, unit_singular, unit_one, unit_two, unit_few, unit_many)",
    )
    .eq("id", participantId)
    .eq("user_id", session.userId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) return <ErrorState body="تعذّر جلب مشاركتك." />;
  if (!participant) notFound();
  const program = participant.programs as unknown as {
    id: string;
    name: string;
    section_label: string | null;
    unit_singular: string | null;
    unit_one: string | null;
    unit_two: string | null;
    unit_few: string | null;
    unit_many: string | null;
  };

  const [bookableResult, mineResult, rangesResult, sectionsResult] = await Promise.all([
    db.rpc("fn_my_bookable", { p_participant_id: participantId }),
    db.rpc("fn_my_bookings", { p_participant_id: participantId }),
    participant.track_id
      ? db
          .from("track_content_ranges")
          .select("from_sequence, to_sequence, sort_order")
          .eq("track_id", participant.track_id)
          .is("deleted_at", null)
      : null,
    db
      .from("material_sections")
      .select("id, name, unit_count")
      .eq("program_id", program.id)
      .is("deleted_at", null)
      .order("sort_order")
      .order("created_at"),
  ]);
  if (bookableResult.error || mineResult.error || rangesResult?.error || sectionsResult.error) {
    return <ErrorState body="تعذّر جلب المواعيد." />;
  }

  const share: TrackShare | null = participant.track_id
    ? {
        id: participant.track_id,
        name: "",
        ranges: (rangesResult?.data ?? []).map((r) => ({ from: r.from_sequence, to: r.to_sequence, sortOrder: r.sort_order })),
      }
    : null;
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
  const clock = now().getTime();
  const after = (at: string) => toDate(at).getTime() > clock;

  // صفٌّ لكل موعد ← نوعٌ بمواعيده.
  const types = new Map<string, BookableType>();
  for (const r of bookableResult.data ?? []) {
    const type =
      types.get(r.type_id) ??
      ({
        id: r.type_id,
        name: r.type_name,
        description: r.description,
        mode: r.mode,
        quota: r.quota,
        used: r.used,
        cutoffHours: r.cutoff_hours,
        rangeEnabled: r.range_enabled,
        rangeMax: r.range_max_units,
        forExam: r.for_exam,
        slots: [],
      } satisfies BookableType);
    type.slots.push({
      id: r.slot_id,
      startsAt: r.starts_at,
      duration: r.duration_minutes,
      place: r.place,
      seatsLeft: Math.max(0, r.capacity - r.booked),
      open: after(r.closes_at),
      closesAt: r.closes_at,
      mine: r.mine,
    });
    types.set(r.type_id, type);
  }

  const mine: MyBooking[] = (mineResult.data ?? []).map((b) => {
    const spans = ((b.recitals ?? []) as { from_day: number; to_day: number; units: number }[]).map(
      (r): RecitalSpan => ({ fromDay: r.from_day, toDay: r.to_day, units: r.units }),
    );
    return {
      id: b.booking_id,
      typeId: b.type_id,
      typeName: b.type_name,
      mode: b.mode,
      rangeEnabled: b.range_enabled,
      slotId: b.slot_id,
      startsAt: b.starts_at,
      duration: b.duration_minutes,
      place: b.place,
      from: b.from_sequence,
      to: b.to_sequence,
      units: b.unit_count,
      range:
        b.from_sequence !== null && b.to_sequence !== null
          ? bookingRangeText(material, share, b.from_sequence, b.to_sequence)
          : null,
      queue: b.queue,
      changeable: after(b.closes_at),
      closesAt: b.closes_at,
      // يمضي الموعد بانتهائه لا ببدئه — الجاري يبقى في «حجوزاتي».
      past: toDate(b.starts_at).getTime() + b.duration_minutes * 60_000 <= clock,
      queued: b.reception === "queued",
      result: b.recital_enabled ? recitalText(material, spans, b.recital_closes_at, clock) : null,
      absent: b.recital_enabled && recitalStatus(spans, b.recital_closes_at, clock) === "absent",
    };
  });

  return (
    <MyBookingsView
      participantId={participantId}
      programName={program.name}
      types={[...types.values()]}
      mine={mine}
      units={share ? unitOptions(material, share) : []}
      share={share}
      material={material}
    />
  );
}
