import { notFound } from "next/navigation";
import { DEFAULT_PAGE_SIZE } from "@/components/shared/page-size";
import { ErrorState } from "@/components/shared/states";
import { createClient } from "@/lib/db/server";
import { lastOpenDay, toDateInput } from "@/lib/format";
import { authorizeRequest } from "@/lib/permissions/server";
import { kindAllowsExams } from "@/lib/programs/kinds";
import {
  ExamsView,
  type CoverageRow,
  type CriterionRow,
  type ExamSettings,
  type PatternRow,
  type QuestionRow,
  type ResultRow,
} from "./exams-view";

/**
 * الاختبارات وبنك الأسئلة (`adr/0048`): تعريف كل اختبار بإعداداته المخصّصة،
 * ومعايير الخصم للتحكيم، وأنماط الأسئلة بصعوبتها (`adr/0069`)، والبنك بإدخاله
 * واستيراده. `?page=` و`?q=` للبنك.
 */
export default async function ExamsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const { id } = await params;
  const { page: pageParam, q } = await searchParams;

  const authz = await authorizeRequest({
    permission: "exams.manage",
    programId: id,
    resourceProgramId: id,
  });
  if (!authz.ok) return <ErrorState title="غير مصرَّح" body={authz.message} />;

  const page = Math.max(1, Number(pageParam) || 1);
  const from = (page - 1) * DEFAULT_PAGE_SIZE;
  const search = (q ?? "").trim().slice(0, 100);

  const db = await createClient();
  let questionsQuery = db
    .from("questions")
    .select(
      "id, track_id, text, question_type, usage, score, correct_answer_text, pattern_id, parent_question_id, content_units(sequence), question_options(text, is_correct, sort_order, deleted_at)",
      { count: "exact" },
    )
    .eq("program_id", id)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .range(from, from + DEFAULT_PAGE_SIZE - 1);
  if (search) questionsQuery = questionsQuery.ilike("text", `%${search.replace(/[%_]/g, "")}%`);

  const [
    programResult,
    tracksResult,
    examsResult,
    criteriaResult,
    questionsResult,
    unitsResult,
    coverageResult,
    lockResult,
    patternsResult,
    patternsLockResult,
  ] = await Promise.all([
    db.from("programs").select("id, kind").eq("id", id).is("deleted_at", null).maybeSingle(),
    db.from("tracks").select("id, name").eq("program_id", id).is("deleted_at", null).order("sort_order"),
    db
      .from("exams")
      .select(
        "id, name, exam_type, stage, track_id, pass_percentage, question_count, entry_percentage, prerequisite_exam_id, seconds_per_question, max_skips, max_attempts, scope_from_pct, scope_to_pct, opens_at, closes_at, eligibility_at, judge_count, award_percentage, difficulty_easy_pct, difficulty_medium_pct, difficulty_hard_pct, track_question_counts",
      )
      .eq("program_id", id)
      .is("deleted_at", null)
      .order("created_at"),
    db
      .from("deduction_criteria")
      .select("id, label, deduction_value, description, zeroes_question")
      .eq("program_id", id)
      .is("question_id", null)
      .is("deleted_at", null)
      .order("sort_order")
      .order("created_at"),
    questionsQuery,
    db
      .from("content_units")
      .select("sequence")
      .eq("program_id", id)
      .is("deleted_at", null)
      .order("sequence", { ascending: false })
      .limit(1),
    // الصالح لكل اختبارٍ في كل مسار ضمن نطاق دخوله — العدد العامّ يُخفي المسار الناقص.
    db.rpc("fn_bank_coverage", { p_program_id: id }),
    // ما بدأ من الاختبارات — إعدادات درجته مقفلة، وتغييرها تعديلٌ رجعي بسبب.
    db.rpc("fn_exam_lock_state", { p_program_id: id }),
    db
      .from("question_patterns")
      .select("id, name, difficulty, sort_order, opening_deduction")
      .eq("program_id", id)
      .is("deleted_at", null)
      .order("sort_order")
      .order("created_at"),
    // بدأ اختبارٌ موزَّع — صعوبة النمط وترتيبه تعديلٌ رجعي بسبب.
    db.rpc("fn_patterns_locked", { p_program_id: id }),
  ]);

  if (programResult.error || tracksResult.error || examsResult.error || criteriaResult.error || questionsResult.error || coverageResult.error || lockResult.error || patternsResult.error || patternsLockResult.error) {
    return <ErrorState body="تعذّر جلب الاختبارات." />;
  }
  if (!programResult.data) notFound();
  if (!kindAllowsExams(programResult.data.kind)) {
    return <ErrorState title="لا اختبارات في هذا البرنامج" body="الاختبارات لبرامج المسابقة وحدها." />;
  }

  const lockedIds = new Set((lockResult.data ?? []).filter((l) => l.locked).map((l) => l.exam_id));
  const exams: ExamSettings[] = (examsResult.data ?? []).map((e) => ({
    locked: lockedIds.has(e.id),
    id: e.id,
    name: e.name,
    examType: e.exam_type,
    stage: e.stage,
    trackId: e.track_id,
    passPercentage: Number(e.pass_percentage),
    questionCount: e.question_count,
    entryPercentage: e.entry_percentage === null ? null : Number(e.entry_percentage),
    prerequisiteExamId: e.prerequisite_exam_id,
    secondsPerQuestion: e.seconds_per_question,
    maxSkips: e.max_skips,
    maxAttempts: e.max_attempts,
    scopeFromPct: e.scope_from_pct === null ? null : Number(e.scope_from_pct),
    scopeToPct: e.scope_to_pct === null ? null : Number(e.scope_to_pct),
    opensOn: e.opens_at ? toDateInput(e.opens_at) : "",
    closesOn: e.closes_at ? lastOpenDay(e.closes_at) : "",
    eligibilityOn: e.eligibility_at ? toDateInput(e.eligibility_at) : "",
    judgeCount: e.judge_count,
    awardPercentage: e.award_percentage === null ? null : Number(e.award_percentage),
    easyPct: e.difficulty_easy_pct,
    mediumPct: e.difficulty_medium_pct,
    hardPct: e.difficulty_hard_pct,
    trackCounts: (e.track_question_counts ?? {}) as Record<string, number>,
  }));

  // نتائج كل اختبارٍ عن بعد — من دالةٍ تحرس الصلاحية وتشتقّ الأعلى.
  const remote = exams.filter((e) => e.examType === "remote");
  // المهجورة المنقضية مهلتُها تُختم قبل القراءة — فـ«الجارية» جاريةٌ فعلاً.
  await Promise.all(remote.map((e) => db.rpc("fn_seal_exam", { p_exam_id: e.id })));
  const resultSets = await Promise.all(remote.map((e) => db.rpc("fn_exam_results", { p_exam_id: e.id })));
  if (resultSets.some((r) => r.error)) return <ErrorState body="تعذّر جلب نتائج الاختبار." />;
  const results: ResultRow[] = remote.flatMap((e, i) =>
    (resultSets[i]!.data ?? []).map((r) => ({
      key: `${e.id}-${r.participant_id}`,
      examName: e.name,
      name: r.full_name,
      registrationNo: r.registration_no,
      trackId: r.track_id,
      attempts: r.attempts,
      open: r.open_attempt,
      bestPercent: r.best_percent === null ? null : Number(r.best_percent),
      passed: r.passed,
      textsOpened: r.texts_opened,
    })),
  );

  const criteria: CriterionRow[] = (criteriaResult.data ?? []).map((c) => ({
    id: c.id,
    label: c.label,
    value: Number(c.deduction_value),
    description: c.description,
    zeroes: c.zeroes_question,
  }));

  // عدد أسئلة كل نمط، ونصّ أصل كل تابعٍ في الصفحة، وعدد توابع كل سؤالٍ فيها.
  const pageRows = questionsResult.data ?? [];
  const parentIds = [...new Set(pageRows.map((r) => r.parent_question_id).filter((x): x is string => x !== null))];
  const [patternCounts, parentsResult, childrenResult] = await Promise.all([
    Promise.all(
      (patternsResult.data ?? []).map((pt) =>
        db
          .from("questions")
          .select("id", { count: "exact", head: true })
          .eq("pattern_id", pt.id)
          .is("deleted_at", null),
      ),
    ),
    parentIds.length
      ? db.from("questions").select("id, text, deleted_at").in("id", parentIds)
      : Promise.resolve({ data: [] as { id: string; text: string; deleted_at: string | null }[], error: null }),
    pageRows.length
      ? db
          .from("questions")
          .select("parent_question_id")
          .in("parent_question_id", pageRows.map((r) => r.id))
          .is("deleted_at", null)
      : Promise.resolve({ data: [] as { parent_question_id: string | null }[], error: null }),
  ]);
  if (patternCounts.some((c) => c.error) || parentsResult.error || childrenResult.error) {
    return <ErrorState body="تعذّر جلب أنماط الأسئلة." />;
  }
  // الأصل المؤرشف كالغائب: تابعه لا يُسحب، وحفظه مربوطاً به يُرفض (مراجعة م٢).
  const parentText = new Map((parentsResult.data ?? []).filter((r) => r.deleted_at === null).map((r) => [r.id, r.text]));
  const childCount = new Map<string, number>();
  for (const c of childrenResult.data ?? []) {
    if (c.parent_question_id) childCount.set(c.parent_question_id, (childCount.get(c.parent_question_id) ?? 0) + 1);
  }
  const patterns: PatternRow[] = (patternsResult.data ?? []).map((pt, i) => ({
    id: pt.id,
    name: pt.name,
    difficulty: pt.difficulty,
    questions: patternCounts[i]!.count ?? 0,
    openingDeduction: pt.opening_deduction === null ? null : Number(pt.opening_deduction),
  }));

  const questions: QuestionRow[] = pageRows.map((row) => {
    const options = (row.question_options ?? [])
      .filter((o) => o.deleted_at === null)
      .sort((a, b) => a.sort_order - b.sort_order);
    return {
      id: row.id,
      trackId: row.track_id,
      text: row.text,
      type: row.question_type,
      usage: row.usage,
      score: Number(row.score),
      answer: row.correct_answer_text,
      unit: row.content_units?.sequence ?? 0,
      options: options.map((o) => ({ text: o.text, correct: o.is_correct })),
      patternId: row.pattern_id,
      parentId: row.parent_question_id,
      parentText: row.parent_question_id ? (parentText.get(row.parent_question_id) ?? null) : null,
      children: childCount.get(row.id) ?? 0,
    };
  });

  return (
    <ExamsView
      programId={id}
      tracks={tracksResult.data ?? []}
      exams={exams}
      criteria={criteria}
      patterns={patterns}
      patternsLocked={patternsLockResult.data === true}
      questions={questions}
      questionTotal={questionsResult.count ?? 0}
      page={page}
      lastUnit={unitsResult.data?.[0]?.sequence ?? 0}
      results={results}
      coverage={(coverageResult.data ?? []).map(
        (c): CoverageRow => ({
          key: `${c.exam_id}-${c.track_id}`,
          examName: c.exam_name,
          trackName: c.track_name,
          scopeUnits: c.scope_units,
          available: c.available,
          needed: c.needed,
          levels: [
            { level: "easy", available: c.easy_available, needed: c.easy_needed },
            { level: "medium", available: c.medium_available, needed: c.medium_needed },
            { level: "hard", available: c.hard_available, needed: c.hard_needed },
          ],
          untagged: c.untagged,
          orphans: c.orphans,
        }),
      )}
    />
  );
}
