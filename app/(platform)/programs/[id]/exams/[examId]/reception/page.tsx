import Link from "next/link";
import { notFound } from "next/navigation";
import { ErrorState } from "@/components/shared/states";
import { createClient } from "@/lib/db/server";
import { now, toDateInput } from "@/lib/format";
import { authorizeRequest } from "@/lib/permissions/server";
import { z } from "@/lib/validation/z";
import { ReceptionView, type ReceptionBooker, type ReceptionSession } from "./reception-view";

/**
 * استقبال النهائي يوم الاختبار (adr/0080): حاجزو مواعيد اليوم بأوقاتهم، وزرّ «إلى لجنة»
 * يُسندهم لجلسات اليوم — أقلّها انتظاراً أولاً — فتُسحب أسئلتهم لحظتها. ومنها يُسنَد من
 * نُسِّق له بلا حجز. كل ذلك بدوالّ قائمة تحرس `exams.manage`، بلا دالة جديدة.
 */
export default async function ReceptionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; examId: string }>;
  searchParams: Promise<{ day?: string }>;
}) {
  const { id, examId } = await params;
  const { day: dayParam } = await searchParams;
  if (!z.uuid().safeParse(examId).success) notFound();

  const authz = await authorizeRequest({
    permission: "exams.manage",
    programId: id,
    resourceProgramId: id,
  });
  if (!authz.ok) return <ErrorState title="غير مصرَّح" body={authz.message} />;
  // كشوف المواعيد تحرسها «قراءة المشاركين» (fn_slot_roster) — فالاستقبال يحتاجها مع إدارة الاختبار.
  const readers = await authorizeRequest({
    permission: "participants.read",
    programId: id,
    resourceProgramId: id,
  });
  if (!readers.ok) return <ErrorState title="غير مصرَّح" body={readers.message} />;

  const db = await createClient();
  const { data: exam } = await db
    .from("exams")
    .select("id, name, exam_type, judge_count")
    .eq("id", examId)
    .eq("program_id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!exam || exam.exam_type !== "oral") notFound();

  const [sessionsResult, typesResult, eligibility, tracksResult] = await Promise.all([
    db
      .from("exam_sessions")
      .select("id, name, scheduled_at, location, status, session_participants(participant_id, deleted_at, absent_at)")
      .eq("exam_id", examId)
      .is("deleted_at", null)
      .order("scheduled_at"),
    db.from("booking_types").select("id").eq("program_id", id).eq("exam_id", examId).is("deleted_at", null),
    db.rpc("fn_final_eligibility", { p_exam_id: examId }),
    db.from("tracks").select("id, name").eq("program_id", id).is("deleted_at", null).order("sort_order"),
  ]);
  if (sessionsResult.error || typesResult.error || eligibility.error || tracksResult.error) {
    return <ErrorState body="تعذّر جلب الاستقبال." />;
  }

  const sessionsAll = sessionsResult.data ?? [];

  // مواعيد أنواع الحجز المربوطة بهذا الاختبار (adr/0079).
  const typeIds = (typesResult.data ?? []).map((t) => t.id);
  let slots: { id: string; starts_at: string }[] = [];
  if (typeIds.length > 0) {
    const { data, error: slotsError } = await db
      .from("booking_slots")
      .select("id, starts_at")
      .in("type_id", typeIds)
      .is("deleted_at", null)
      .order("starts_at");
    if (slotsError) return <ErrorState body="تعذّر جلب المواعيد." />;
    slots = data ?? [];
  }

  // أيام الجلسات وأيام المواعيد معاً — فلا يختفي حاجزو يومٍ لم تُنشأ جلساته بعد.
  // واليوم المعروض: المطلوب، أو اليوم إن كان من أيامه، أو أقرب يومٍ قادم.
  const days = [
    ...new Set([...sessionsAll.map((s) => toDateInput(s.scheduled_at)), ...slots.map((s) => toDateInput(s.starts_at))]),
  ].sort();
  const today = toDateInput(now());
  const day =
    dayParam && days.includes(dayParam)
      ? dayParam
      : days.includes(today)
        ? today
        : (days.find((d) => d > today) ?? days.at(-1) ?? today);

  const daySessions = sessionsAll.filter((s) => toDateInput(s.scheduled_at) === day);
  const evaluations = await Promise.all(
    daySessions.map((s) => db.rpc("fn_session_evaluations", { p_session_id: s.id })),
  );
  if (evaluations.some((e) => e.error)) return <ErrorState body="تعذّر جلب حال التحكيم." />;

  // من أُسند في أي جلسة من الاختبار، ولو في يوم آخر — فلا يُعرض للإسناد المباشر.
  const assignedAnywhere = new Map<string, { sessionId: string; absent: boolean }>();
  for (const s of sessionsAll) {
    for (const p of s.session_participants ?? []) {
      if (p.deleted_at === null)
        assignedAnywhere.set(p.participant_id, {
          sessionId: s.id,
          absent: p.absent_at !== null,
        });
    }
  }

  const judgeCount = exam.judge_count ?? 0;
  const sessions: ReceptionSession[] = daySessions.map((s, i) => {
    const evs = evaluations[i]!.data ?? [];
    const present = (s.session_participants ?? []).filter((p) => p.deleted_at === null && p.absent_at === null);
    // ينتظر = أُسند وحضر ولم تكتمل اعتمادات لجنته عليه.
    const waiting = present.filter(
      (p) => evs.filter((e) => e.participant_id === p.participant_id && e.approved).length < Math.max(judgeCount, 1),
    ).length;
    return {
      id: s.id,
      name: s.name,
      scheduledAt: s.scheduled_at,
      location: s.location,
      closed: s.status === "closed",
      assigned: present.length,
      waiting,
    };
  });
  const sessionName = new Map(sessionsAll.map((s) => [s.id, s.name]));
  const trackName = new Map((tracksResult.data ?? []).map((t) => [t.id, t.name]));

  // حاجزو اليوم المعروض.
  let bookers: ReceptionBooker[] = [];
  if (slots.length > 0) {
    const daySlots = slots.filter((s) => toDateInput(s.starts_at) === day);
    const rosters = await Promise.all(daySlots.map((s) => db.rpc("fn_slot_roster", { p_slot_id: s.id })));
    if (rosters.some((r) => r.error)) return <ErrorState body="تعذّر جلب كشوف المواعيد." />;
    const trackOf = new Map((eligibility.data ?? []).map((r) => [r.participant_id, r.track_id]));
    const statusOf = new Map((eligibility.data ?? []).map((r) => [r.participant_id, r.status]));
    bookers = daySlots.flatMap((slot, i) =>
      (rosters[i]!.data ?? []).map((r) => {
        const at = assignedAnywhere.get(r.participant_id);
        return {
          bookingId: r.booking_id,
          participantId: r.participant_id,
          name: r.full_name,
          registrationNo: r.registration_no,
          track: trackName.get(trackOf.get(r.participant_id) ?? r.booked_track_id) ?? "—",
          slotAt: slot.starts_at,
          sessionId: at?.sessionId ?? null,
          sessionName: at ? (sessionName.get(at.sessionId) ?? "—") : null,
          absent: at?.absent ?? false,
          // الإسناد للمتأهل بقرار الفرز وحده (fn_move_participant).
          qualified: statusOf.get(r.participant_id) === "qualified",
        };
      }),
    );
  }

  // من حجز موعدين في اليوم يُعرض مرةً بأبكرهما (المواعيد مرتّبة).
  const seen = new Set<string>();
  bookers = bookers.filter((b) => (seen.has(b.participantId) ? false : (seen.add(b.participantId), true)));

  // الإسناد المباشر (الأربعاء والخميس بالتنسيق): المتأهلون غير المُسنَدين وغير الحاجزين اليوم.
  const bookedToday = new Set(bookers.map((b) => b.participantId));
  const direct = (eligibility.data ?? [])
    .filter(
      (r) => r.status === "qualified" && !assignedAnywhere.has(r.participant_id) && !bookedToday.has(r.participant_id),
    )
    .map((r) => ({
      participantId: r.participant_id,
      name: r.full_name,
      registrationNo: r.registration_no,
      track: trackName.get(r.track_id) ?? "—",
    }));

  return (
    <>
      <p>
        <Link href={`/programs/${id}/exams/${examId}`}>{exam.name}</Link>
      </p>
      <ReceptionView
        programId={id}
        examId={examId}
        examName={exam.name}
        days={days}
        day={day}
        sessions={sessions}
        bookers={bookers}
        direct={direct}
        linked={typeIds.length > 0}
      />
    </>
  );
}
