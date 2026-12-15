import { formatRegistrationNo } from "@/lib/programs/registration";
import { notFound } from "next/navigation";
import { JourneyBail } from "@/components/shared/journey-bail";
import { ErrorState } from "@/components/shared/states";
import { getSession } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { now, toDate, toDateInput, toTimeInput } from "@/lib/format";
import {
  canMark,
  canUndo,
  defaultDay,
  followsPlan,
  lastViewableDay,
  lastVisibleDay,
  pace,
  parseJourneyState,
  resolveDay,
  type JourneyState,
} from "@/lib/participants/journey";
import { countedText, spanParts, type TrackShare, type UnitTextDisplay } from "@/lib/plans/engine";
import { readerSequences, toUnitText, UNIT_WINDOW, type UnitTextPayload } from "@/lib/participants/unit-reader";
import { withStarts, type Material } from "@/lib/programs/material";
import { weekRange, weekStrip } from "@/lib/participants/progress-view";
import { EligibilityCard, FinalCard, toEligibility, toFinals } from "./final-card";
import { JourneyView, type ArchiveRow, type TaskRow } from "./journey-view";

export default async function JourneyDayPage({
  params,
  searchParams,
}: {
  params: Promise<{ participantId: string }>;
  searchParams: Promise<{ day?: string; joined?: string }>;
}) {
  const { participantId } = await params;
  const { day, joined } = await searchParams;

  const session = await getSession();
  if (session.status !== "active") {
    return <ErrorState title="غير مصرَّح" body="سجّل الدخول لترى رحلتك." />;
  }

  const db = await createClient();

  // المشاركة للمستخدم نفسه أو لا شيء. دوالّ المحرّك تحرس نفسها كذلك، لكن
  // الصفحة لا تُظهر عنواناً لمشاركةٍ لا تخصّه ثم تفشل في محتواها.
  const { data: participant, error: participantError } = await db
    .from("participants")
    .select(
      "id, status, track_id, registration_no, programs!inner(id, name, slug, contact, registration_prefix, section_label, unit_singular, unit_one, unit_two, unit_few, unit_many), tracks(id, name, material_url)",
    )
    .eq("id", participantId)
    .eq("user_id", session.userId)
    .is("deleted_at", null)
    .maybeSingle();

  if (participantError) return <ErrorState body="تعذّر جلب مشاركتك." />;
  if (!participant) notFound();

  const program = participant.programs as unknown as {
    id: string;
    name: string;
    slug: string;
    contact: string;
    registration_prefix: string | null;
    section_label: string | null;
    unit_singular: string | null;
    unit_one: string | null;
    unit_two: string | null;
    unit_few: string | null;
    unit_many: string | null;
  };
  const track = participant.tracks as unknown as { id: string; name: string; material_url: string | null } | null;
  // «رحلتي» تُدخل صاحب المشاركة الواحدة إلى هنا مباشرة — فرابطها في المخرج يدور به (ر١).
  // والعدد من الجلسة: مشاركاته ببرامجها، والبرنامج المحجوب يُسقط منها كما يُسقطه ربط «رحلتي»
  // الداخلي — فلا يختلف العددان فيدور الرابط (المراجعة ١)، ولا سؤال زائد في كل فتح.
  const participations = session.programSlugs.length;
  const bail = (title: string, body: string) => (
    <JourneyBail
      title={title}
      body={body}
      programName={program.name}
      programSlug={program.slug}
      contact={program.contact}
      registrationNo={formatRegistrationNo(program.registration_prefix, participant.registration_no)}
      listLink={participations > 1}
    />
  );

  if (!participant.track_id || !track) {
    return bail("لم يُحدَّد مسارك", "تواصل مع إدارة البرنامج ليُحدَّد مسارك، وبعدها يظهر واجبك هنا.");
  }
  // الأسئلة الثلاثة معاً — لا يقرأ أحدها ما يكتبه غيره (خطة الأداء ٢٤ نوفمبر · ب١):
  // - النهائي: تأهّله وجلسته، ونتيجته بعد نشرها (الدفعة د). تعذّره يُخفي بطاقته ولا يُسقط الصفحة.
  // - حالة التأهل بين لحظة الأهلية وحسم الفرز (خطة دليل المشارك · هـ) — تعذّرها يُخفيها كذلك.
  // - الحال، لمن يتبع الخطة وحده — وقراءتها تسوّي ما مضى أولاً، فالأرشيف بعدها كاملٌ إلى الآن
  //   (adr/0041). والدالتان قبلها لا تقرآن الأرشيف ولا الإتمامات، فلا تنتظرانها.
  const plan = followsPlan(participant.status);
  const [finalResult, eligibilityResult, stateResult] = await Promise.all([
    db.rpc("fn_my_final", { p_participant_id: participantId }),
    db.rpc("fn_my_eligibility", { p_participant_id: participantId }),
    plan ? db.rpc("fn_journey_state", { p_participant_id: participantId }) : null,
  ]);
  const finals = toFinals(finalResult.data ?? []);
  const eligibility = toEligibility(eligibilityResult.data ?? []);

  // من انتهت رحلته لا يُرصد له شيء، فيُقال له ذلك — لا «تواصل مع الإدارة» لمن أنهى البرنامج.
  // ويرى نتيجته أولاً — ثم المخرج.
  if (!plan || !stateResult) {
    return (
      <>
        {eligibility.map((e) => (
          <EligibilityCard key={e.examId} eligibility={e} />
        ))}
        {finals.map((f) => (
          <FinalCard key={f.examId} final={f} />
        ))}
        {bail("انتهت رحلتك في هذا البرنامج", "سجلّك محفوظ. تابع إعلانات الجمعية للدورة القادمة.")}
      </>
    );
  }

  // ══ الحال ══
  if (stateResult.error) return <ErrorState body="تعذّر جلب حالك في الخطة." />;
  let state: JourneyState | null;
  try {
    state = parseJourneyState(stateResult.data);
  } catch {
    return <ErrorState body="تعذّر جلب حالك في الخطة." />;
  }
  if (!state) return bail("لا خطة لمسارك", "خطة مسارك ليست جاهزة.");

  const requested = day && /^\d+$/.test(day) ? Number(day) : null;
  const shown = resolveDay(state, requested);

  const week = weekRange(state.today);
  const [tasksResult, rangesResult, sectionsResult, archiveResult, recordResult, examsResult, calendarResult, bookableResult, displayResult] = await Promise.all([
    db.rpc("fn_day_tasks", { p_participant_id: participantId, p_day: shown }),
    db
      .from("track_content_ranges")
      .select("from_sequence, to_sequence, sort_order")
      .eq("track_id", state.trackId)
      .is("deleted_at", null),
    db
      .from("material_sections")
      .select("id, name, unit_count")
      .eq("program_id", program.id)
      .is("deleted_at", null)
      .order("sort_order")
      .order("created_at"),
    db
      .from("commitment_archive")
      .select("id, plan_id, calendar_date, status, plan_day, completed_days, compensated_at")
      .eq("participant_id", participantId)
      // سجلّ مساره الحالي — وبه تُعدّ أيام تعثّره فوقه، فلا يختلف العدّ عن القائمة.
      .eq("track_id", state.trackId)
      .is("deleted_at", null)
      .order("calendar_date", { ascending: false })
      .limit(400),
    // أيامه في مساراتٍ قبل هذا — تبقى ظاهرة بعد نقله (adr/0027).
    db.rpc("fn_participant_record", { p_participant_id: participantId }),
    // اختباراته عن بعد بموانعها (adr/0048) — من الدالة التي يرفض بها البدء.
    db.rpc("fn_my_exams", { p_participant_id: participantId }),
    // أيام الأسبوع وراحته لشريط الأسبوع (المرحلة ب · ب١) — تعذّره يُخفي الشريط وحده.
    db.rpc("fn_my_calendar", { p_participant_id: participantId, p_from: week.from, p_to: week.to }),
    // المواعيد القابلة للحجز (adr/0065) — بطاقةٌ إليها، وتعذّرها يُخفيها وحدها.
    db.rpc("fn_my_bookable", { p_participant_id: participantId }),
    // حقولٌ تعرض نصوص وحداتها (`adr/0067`) — والتعذّر يُخفي النصوص وحدها ولا يُسقط اليوم.
    db.from("task_fields").select("id, text_display").eq("program_id", program.id).neq("text_display", "hidden"),
  ]);

  // **لا استعلام يبتلع خطأه.** نصيبٌ فارغ يجعل كل نطاقٍ «بعد آخر نصيب المسار».
  if (tasksResult.error) return <ErrorState body="تعذّر جلب واجب اليوم." />;
  if (rangesResult.error || sectionsResult.error) return <ErrorState body="تعذّر جلب مادة مسارك." />;
  if (archiveResult.error || recordResult.error) return <ErrorState body="تعذّر جلب سجلّ التزامك." />;
  const priorDays = (recordResult.data ?? []).filter((r) => !r.is_current).reduce((sum, r) => sum + r.done_days, 0);

  const share: TrackShare = {
    id: state.trackId,
    name: track.name,
    ranges: (rangesResult.data ?? []).map((r) => ({ from: r.from_sequence, to: r.to_sequence, sortOrder: r.sort_order })),
  };
  // المادة المقسّمة تُعرض بالباب ورقمه فيه (adr/0039)، وغيرها بالأرقام.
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

  const rawTasks = tasksResult.data ?? [];
  const spans = rawTasks.map((t) =>
    t.kind === "counted"
      ? [{ text: countedText(t.value, t.count_unit), from: null, to: null }]
      : t.kind === "explicit" && t.is_material_linked && (t.ord_from === null || t.ord_to === null)
        ? [{ text: "خارج نصيب مسارك", from: null, to: null }]
        : spanParts(t.is_material_linked, share, material, t.ord_from, t.ord_to),
  );

  // نص الوحدات (`adr/0067`): إعداد عرض كل حقل، ومقاطعه بالأرقام المتّصلة.
  const parts = spans.map((ps) => ps.flatMap((p) => (p.from !== null && p.to !== null ? [{ from: p.from, to: p.to }] : [])));
  const display = new Map<string, UnitTextDisplay>(
    displayResult.error ? [] : (displayResult.data ?? []).map((f) => [f.id, f.text_display]),
  );
  const displayOf = (i: number): UnitTextDisplay =>
    (parts[i] ?? []).length > 0 ? (display.get(rawTasks[i]!.task_field_id) ?? "hidden") : "hidden";

  // أوائل الوحدات («إنما الأعمال بالنيات…») لطرفَي كل مقطع — المكتوبة، وإلا المشتقّة من النص
  // الكامل. ونافذةٌ أولى من نصوص الحقل «الظاهر» تُجلب معها، وما بعدها عند بلوغه.
  const needed = new Set<number>();
  const preload = new Set<number>();
  rawTasks.forEach((_, i) => {
    for (const p of parts[i] ?? []) {
      needed.add(p.from);
      needed.add(p.to);
    }
    if (displayOf(i) === "shown") for (const seq of readerSequences(parts[i] ?? []).slice(0, UNIT_WINDOW)) preload.add(seq);
  });
  const units = new Map<number, UnitTextPayload>();
  // تعذّر الجلب لا يُعرض «لا نص لهذه الوحدة»: العارض يجلب بنفسه ويقول الخطأ إن تكرّر.
  let preloaded = false;
  if (needed.size > 0 || preload.size > 0) {
    const { data, error } = await db
      .from("content_units")
      .select("sequence, label, full_text, attribution")
      .eq("program_id", program.id)
      .in("sequence", [...needed, ...preload])
      .is("deleted_at", null);
    preloaded = !error;
    for (const unit of data ?? []) units.set(unit.sequence, toUnitText(unit));
  }
  const openingOf = (seq: number | null) => (seq === null ? null : (units.get(seq)?.opening ?? null));

  const clock = toTimeInput(now());
  const s = state;
  const tasks: TaskRow[] = rawTasks.map((t, i) => ({
    fieldId: t.task_field_id,
    label: t.label,
    isRequired: t.is_required,
    lines: (spans[i] ?? []).map((p) => ({
      text: p.text,
      fromLabel: openingOf(p.from),
      toLabel: p.to !== p.from ? openingOf(p.to) : null,
    })),
    display: displayOf(i),
    parts: parts[i] ?? [],
    repetition: t.repetition,
    count: t.count,
    markedAt: t.marked_at,
    undoable: t.marked_at !== null && canUndo(s, shown, toDateInput(t.marked_at), clock),
  }));

  const archive: ArchiveRow[] = (archiveResult.data ?? []).map((a) => ({
    id: a.id,
    date: a.calendar_date,
    status: a.status,
    planDay: a.plan_day,
    completedDays: a.completed_days,
    compensated: a.compensated_at !== null,
  }));

  // الشريط من أرشيف **خطته** وحدها — فلا يفتح يوماً من خطةٍ سابقة (مراجعة الخطة ر٤). والقائمة
  // بالمسار كما كانت، فيبقى عدّ التعثّر فوقها مطابقاً لما تعدّه الحال.
  const strip = calendarResult.error
    ? null
    : weekStrip({
        calendar: (calendarResult.data ?? []).map((c) => ({ date: c.calendar_date, isProgramDay: c.is_program_day })),
        archive: (archiveResult.data ?? [])
          .filter((a) => a.plan_id === s.planId)
          .map((a) => ({
            date: a.calendar_date,
            status: a.status,
            compensated: a.compensated_at !== null,
            planDay: a.plan_day,
            completedDays: a.completed_days ?? [],
          })),
        today: state.today,
        // «قبل بدايتك» حتى يومه الأول في الحكم — لا بداية البرنامج (مراجعة ش١ ١).
        startDate: state.judgeStart,
        completedToday: state.completedToday,
        lastVisible: lastVisibleDay(state),
      });

  return (
    <JourneyView
      week={strip}
      todayDay={defaultDay(s)}
      participantId={participantId}
      justJoined={joined === "1"}
      registrationNo={formatRegistrationNo(program.registration_prefix, participant.registration_no)}
      programName={program.name}
      trackName={track.name}
      materialUrl={track.material_url}
      state={state}
      pace={pace(state)}
      day={shown}
      lastDay={lastVisibleDay(state)}
      maxDay={lastViewableDay(state)}
      markable={canMark(state, shown, clock)}
      tasks={tasks}
      material={material}
      // النافذة الأولى من نصوص «الظاهر» — مع الصفحة لا بعدها. وأوائل الأطراف صيغت أعلاه.
      unitTexts={[...units.values()].filter((u) => preload.has(u.sequence))}
      unitsPreloaded={preloaded}
      archive={archive}
      priorDays={priorDays}
      // الاختبار ميزةٌ ثانوية في يوم الحفظ: تعذّرها يُخفي بطاقتها ولا يُسقط الرحلة.
      examsUnavailable={examsResult.error !== null}
      bookings={bookingsHint(bookableResult.data ?? [])}
      finals={finals}
      eligibility={eligibility}
      serverClock={clock}
      exams={(examsResult.data ?? []).map((e) => ({
        id: e.exam_id,
        name: e.name,
        opensAt: e.opens_at,
        closesAt: e.closes_at,
        attempts: e.attempts,
        maxAttempts: e.max_attempts,
        bestPercent: e.best_percent === null ? null : Number(e.best_percent),
        trial: e.exam_type === "trial",
        passed: e.passed,
        open: e.open_attempt_id !== null,
        blocker: e.blockers?.[0] ?? null,
      }))}
    />
  );
}

/**
 * بطاقة المواعيد في «اليوم»: له حجزٌ قادم، أو موعدٌ يقدر على حجزه الآن (مفتوحٌ فيه مقعد وله رصيد).
 * فارغة = لا بطاقة — فلا تقول «مفتوحة» ومواعيدها كلها ممتلئة أو مغلقة.
 */
function bookingsHint(
  rows: readonly {
    type_name: string;
    mine: boolean;
    closes_at: string;
    capacity: number;
    booked: number;
    quota: number | null;
    used: number;
  }[],
): { name: string; mine: boolean } | null {
  const clock = now().getTime();
  const mine = rows.find((r) => r.mine);
  if (mine) return { name: mine.type_name, mine: true };
  const open = rows.find(
    (r) =>
      toDate(r.closes_at).getTime() > clock && r.booked < r.capacity && (r.quota === null || r.used < r.quota),
  );
  return open ? { name: open.type_name, mine: false } : null;
}
