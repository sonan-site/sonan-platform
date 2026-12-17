import { ErrorState } from "@/components/shared/states";
import { createClient } from "@/lib/db/server";
import { authorizeRequest } from "@/lib/permissions/server";
import { BookingsView, type SlotRow, type TypeRow } from "./bookings-view";

/**
 * تبويب «المواعيد» (adr/0065) — أنواع الحجز ومواعيدها، ومنها إلى كشف كل موعد.
 */
export default async function BookingsTab({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const authz = await authorizeRequest({ permission: "programs.write", programId: id, resourceProgramId: id });
  if (!authz.ok) return <ErrorState title="غير مصرَّح" body={authz.message} />;
  const canRoster = (
    await authorizeRequest({ permission: "participants.read", programId: id, resourceProgramId: id })
  ).ok;

  const db = await createClient();
  const [typesResult, slotsResult, countsResult, tracksResult, examsResult] = await Promise.all([
    db
      .from("booking_types")
      .select("id, name, description, visible, mode, quota, cutoff_hours, track_ids, range_enabled, range_max_units, executors, reception, recital_enabled, recital_edit_hours, exam_id")
      .eq("program_id", id)
      .is("deleted_at", null)
      .order("sort_order")
      .order("created_at"),
    db
      .from("booking_slots")
      .select("id, type_id, starts_at, duration_minutes, place, capacity, executors")
      .eq("program_id", id)
      .is("deleted_at", null)
      .order("starts_at"),
    db.rpc("fn_booking_slot_counts", { p_program_id: id }),
    db.from("tracks").select("id, name").eq("program_id", id).is("deleted_at", null).order("sort_order"),
    db.from("exams").select("id, name").eq("program_id", id).eq("exam_type", "oral").is("deleted_at", null).order("created_at"),
  ]);
  if (typesResult.error || slotsResult.error || countsResult.error || tracksResult.error || examsResult.error) {
    return <ErrorState body="تعذّر جلب المواعيد." />;
  }

  const booked = new Map((countsResult.data ?? []).map((c) => [c.slot_id, c.booked]));
  const types: TypeRow[] = (typesResult.data ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description,
    visible: t.visible,
    mode: t.mode,
    quota: t.quota,
    cutoffHours: t.cutoff_hours,
    trackIds: t.track_ids ?? [],
    rangeEnabled: t.range_enabled,
    rangeMax: t.range_max_units,
    executors: t.executors,
    reception: t.reception,
    recitalEnabled: t.recital_enabled,
    recitalEditHours: t.recital_edit_hours,
    examId: t.exam_id,
  }));
  const slots: SlotRow[] = (slotsResult.data ?? []).map((s) => ({
    id: s.id,
    typeId: s.type_id,
    startsAt: s.starts_at,
    duration: s.duration_minutes,
    place: s.place,
    capacity: s.capacity,
    executors: s.executors,
    booked: booked.get(s.id) ?? 0,
  }));

  return (
    <BookingsView programId={id} types={types} slots={slots} tracks={tracksResult.data ?? []} exams={examsResult.data ?? []} canRoster={canRoster} />
  );
}
