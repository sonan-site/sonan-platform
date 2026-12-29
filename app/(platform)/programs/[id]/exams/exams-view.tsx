"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { reportAction } from "@/components/shared/action-notice";
import { DataTable, type Column } from "@/components/shared/data-table";
import { Button, Field, FormActions, Input, Select, Textarea } from "@/components/shared/form";
import { Modal } from "@/components/shared/modal";
import { Messages, Muted, Step, StepForm, TabHead } from "@/components/shared/steps";
import { EMPTY_FORM_STATE } from "@/lib/auth/form-state";
import { durationText } from "@/lib/exams/attempt";
import { bankTemplateCsv, parseBankTable, type BankRow, type BankUsage } from "@/lib/exams/bank-import";
import { difficultyQuotas } from "@/lib/exams/difficulty";
import { formatNumber } from "@/lib/format";
import { EXAM_DEFAULTS } from "@/lib/programs/exam-defaults";
import { READ_FILE_ERROR, readTableFile } from "@/lib/csv/read-table";
import {
  addCriterion,
  archiveCriterion,
  archivePattern,
  archiveQuestion,
  importQuestions,
  moveCriterion,
  movePattern,
  saveExam,
  savePattern,
  saveQuestion,
  searchParents,
  updateCriterion,
  type ParentOption,
} from "./actions";
import styles from "./exams.module.css";

export type ExamSettings = {
  id: string;
  /** بدأ (محاولة · إسناد · حسم) — تغيير درجته رجعيٌّ بسبب. */
  locked: boolean;
  name: string;
  examType: "remote" | "oral" | "trial";
  stage: "interim" | "final";
  trackId: string | null;
  passPercentage: number;
  questionCount: number;
  entryPercentage: number | null;
  prerequisiteExamId: string | null;
  secondsPerQuestion: number | null;
  maxSkips: number | null;
  maxAttempts: number | null;
  /** نطاق الأسئلة عن بعد نسبةً من نصيب المسار (الهجرة ٠٩٨) — فارغٌ: من ٠ إلى نسبة الدخول. */
  scopeFromPct: number | null;
  scopeToPct: number | null;
  opensOn: string;
  closesOn: string;
  /** لحظة احتساب الإنجاز للتأهل (الشفهي) — يومٌ يُحتسب إلى آخره. */
  eligibilityOn: string;
  judgeCount: number | null;
  awardPercentage: number | null;
  /** توزيع الصعوبة (`adr/0069`) — الثلاث فارغة = بلا توزيع. */
  easyPct: number | null;
  mediumPct: number | null;
  hardPct: number | null;
  /** عدد أسئلة الشفهي لكل مسار (`adr/0078`): معرّف المسار ← عدده. الغائب يأخذ «عدد الأسئلة». */
  trackCounts: Record<string, number>;
};

export type CriterionRow = {
  id: string;
  label: string;
  value: number;
  description: string | null;
  /** «لم يحفظ» (adr/0085): يخصم نصيب الحديث المنسي في النهائي والتجريبي. */
  zeroes: boolean;
};

export type Difficulty = "easy" | "medium" | "hard";

/** نمط أسئلة (`adr/0069`) بترتيبه داخل صعوبته — الأول الأصعب. */
export type PatternRow = {
  id: string;
  name: string;
  difficulty: Difficulty;
  questions: number;
  /** خصم الفتح على كل حديث (adr/0073). فارغ = الفتح بلا خصم. */
  openingDeduction: number | null;
};

export type QuestionRow = {
  id: string;
  trackId: string | null;
  text: string;
  type: BankRow["type"];
  usage: BankUsage;
  score: number;
  answer: string;
  unit: number;
  options: { text: string; correct: boolean }[];
  patternId: string | null;
  /** أصله إن كان تابعاً — لا يُسحب إلا معه وبعده مباشرة. */
  parentId: string | null;
  parentText: string | null;
  /** عدد توابعه الحيّة — يُنبَّه إليها عند أرشفته. */
  children: number;
};

export type CoverageRow = {
  key: string;
  examName: string;
  trackName: string;
  /** وحدات المسار التي يُسأل منها الداخل عند نسبة الدخول. */
  scopeUnits: number;
  available: number;
  needed: number;
  /** لكل مستوى ما في النطاق مقابل حصته في المحاولات — والحاجة فارغة للاختبار بلا توزيع. */
  levels: { level: Difficulty; available: number; needed: number | null }[];
  untagged: number;
  orphans: number;
};

export type ResultRow = {
  key: string;
  examName: string;
  name: string;
  registrationNo: number | null;
  trackId: string | null;
  attempts: number;
  open: boolean;
  bestPercent: number | null;
  passed: boolean;
  /** أسئلةٌ فُتح نصها في أعلى محاولة (adr/0070). */
  textsOpened: number;
};

type Track = { id: string; name: string };

const EXAM_TYPE = { remote: "عن بعد", oral: "شفهي حضوري", trial: "تجريبي" } as const;
const EXAM_STAGE = { interim: "مرحلي", final: "نهائي" } as const;
const QUESTION_TYPE = { single: "مفرد", multiple: "متعدد", true_false: "صح وخطأ", open: "مفتوح" } as const;
const USAGE = { remote: "عن بعد", oral: "شفهي", both: "كلاهما" } as const;
const DIFFICULTY: Record<Difficulty, string> = { easy: "سهل", medium: "متوسط", hard: "صعب" };
/** عرض المجموعات من الأصعب — كترتيب الأنماط داخلها. */
const LEVELS: Difficulty[] = ["hard", "medium", "easy"];

const pct = (n: number) => `${formatNumber(n)}٪`;

export function ExamsView({
  programId,
  tracks,
  exams,
  criteria,
  patterns,
  patternsLocked,
  questions,
  questionTotal,
  page,
  lastUnit,
  results,
  coverage,
}: {
  programId: string;
  tracks: Track[];
  exams: ExamSettings[];
  criteria: CriterionRow[];
  patterns: PatternRow[];
  /** بدأ اختبارٌ موزَّع في البرنامج — صعوبة النمط وترتيبه تعديلٌ رجعي بسبب. */
  patternsLocked: boolean;
  questions: QuestionRow[];
  questionTotal: number;
  page: number;
  /** أعلى رقم وحدة في المادة — حدّ «رقم الوحدة» في السؤال. */
  lastUnit: number;
  results: ResultRow[];
  coverage: CoverageRow[];
}) {
  return (
    <>
      <TabHead
        title="الاختبارات"
        lede="إعدادات كل اختبار، ومعايير الخصم التي يعلّم عليها المحكّم، وأنماط الأسئلة بصعوبتها، وبنك الأسئلة الذي يُسحب منه الاختباران."
      />
      <ExamsStep programId={programId} tracks={tracks} exams={exams} hasPatterns={patterns.length > 0} />
      <CriteriaStep programId={programId} criteria={criteria} />
      <PatternsStep programId={programId} patterns={patterns} locked={patternsLocked} />
      <BankStep
        programId={programId}
        tracks={tracks}
        patterns={patterns}
        questions={questions}
        total={questionTotal}
        page={page}
        lastUnit={lastUnit}
        coverage={coverage}
      />
      {exams.some((e) => e.examType === "remote") ? <ResultsStep tracks={tracks} results={results} /> : null}
    </>
  );
}

// ══ ١ · الاختبارات وإعداداتها ══

function settingsSummary(e: ExamSettings, exams: ExamSettings[], tracks: Track[]): string {
  if (e.examType === "trial") {
    const window = [e.opensOn ? `من ${e.opensOn}` : null, e.closesOn ? `إلى ${e.closesOn}` : null].filter(Boolean).join(" ");
    return [
      `${formatNumber(e.questionCount)} سؤالاً شفهياً مما بلغه`,
      `${formatNumber(e.maxAttempts ?? 1)} محاولات`,
      "بلا وقتٍ ولا درجة",
      window || "بلا نافذة",
    ].join(" · ");
  }
  const parts = [`الاجتياز ${pct(e.passPercentage)}`, `${formatNumber(e.questionCount)} سؤالاً`];
  if (e.entryPercentage !== null) parts.push(`الدخول بإنجاز ${pct(e.entryPercentage)}`);
  const pre = exams.find((x) => x.id === e.prerequisiteExamId);
  if (pre) parts.push(`بعد اجتياز «${pre.name}»`);
  if (e.examType === "remote") {
    parts.push(
      `وقت الاختبار ${durationText(e.questionCount * (e.secondsPerQuestion ?? 0), formatNumber)}`,
      `${formatNumber(e.maxAttempts ?? 1)} محاولة`,
    );
    parts.push(`الأسئلة من ${pct(e.scopeFromPct ?? 0)} إلى ${pct(e.scopeToPct ?? (e.entryPercentage || 100))} من المسار`);
  } else {
    // بترتيب المسارات وأسمائها، لا بترتيب مفاتيح الحقل.
    const byTrack = tracks.filter((t) => e.trackCounts[t.id] !== undefined);
    if (byTrack.length) {
      parts.push(`بالمسار: ${byTrack.map((t) => `${t.name} ${formatNumber(e.trackCounts[t.id]!)}`).join("، ")} سؤالاً`);
    }
    parts.push("الأسئلة من خطة المسار كاملة");
    parts.push(`${formatNumber(e.judgeCount ?? 0)} محكّمين`, `الجائزة من ${pct(e.awardPercentage ?? 0)}`);
    parts.push(e.eligibilityOn ? `الإنجاز يُحتسب حتى ${e.eligibilityOn}` : "لحظة احتساب الإنجاز لم تُحدَّد");
  }
  const quotas =
    e.easyPct === null || e.mediumPct === null || e.hardPct === null
      ? null
      : difficultyQuotas(e.questionCount, e.easyPct, e.mediumPct, e.hardPct);
  parts.push(quotas ? `التوزيع ${quotasText(quotas)}` : "بلا توزيع صعوبة");
  return parts.join(" · ");
}

function quotasText(q: { easy: number; medium: number; hard: number }): string {
  return `${formatNumber(q.easy)} سهل · ${formatNumber(q.medium)} متوسط · ${formatNumber(q.hard)} صعب`;
}

function ExamsStep({
  programId,
  tracks,
  exams,
  hasPatterns,
}: {
  programId: string;
  tracks: Track[];
  exams: ExamSettings[];
  hasPatterns: boolean;
}) {
  const [editing, setEditing] = useState<ExamSettings | null>(null);

  const columns: Column<ExamSettings>[] = [
    { key: "name", header: "الاختبار", primary: true, render: (e) => e.name },
    { key: "type", header: "النوع", render: (e) => `${EXAM_TYPE[e.examType]} · ${EXAM_STAGE[e.stage]}` },
    { key: "track", header: "المسار", render: (e) => tracks.find((t) => t.id === e.trackId)?.name ?? "كل المسارات" },
    { key: "settings", header: "الإعدادات", render: (e) => settingsSummary(e, exams, tracks) },
    {
      key: "edit",
      header: "",
      align: "end",
      render: (e) => (
        <span className={styles.rowActions}>
          <Button onClick={() => setEditing(e)} aria-label={`تعديل إعدادات ${e.name}`}>
            تعديل الإعدادات
          </Button>
          {e.examType === "oral" ? (
            <Link className={styles.go} href={`/programs/${programId}/exams/${e.id}`}>
              الفرز والجلسات
            </Link>
          ) : e.examType === "trial" ? (
            <Link className={styles.go} href={`/programs/${programId}/exams/${e.id}/trial`}>
              الأرقام والإعلان
            </Link>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <Step
      n={1}
      title="الاختبارات وإعداداتها"
      why="كل رقمٍ هنا يخصّصه المسؤول: نسبة الدخول والاجتياز، والمحاولات، والوقت، والمحكّمون، والنافذة."
      done={exams.length > 0}
      state={<span>{exams.length === 0 ? "لا اختبارات معرَّفة." : `${formatNumber(exams.length)} اختبارات`}</span>}
    >
      {exams.length > 0 ? (
        <DataTable
          columns={columns}
          rows={exams}
          rowKey={(e) => e.id}
          total={exams.length}
          page={1}
          empty={{ title: "لا اختبارات", body: "" }}
        />
      ) : null}

      <ExamForm programId={programId} tracks={tracks} exams={exams} exam={null} hasPatterns={hasPatterns} />

      <Modal open={editing !== null} title={`إعدادات ${editing?.name ?? ""}`} onClose={() => setEditing(null)}>
        {editing ? (
          <ExamForm
            key={editing.id}
            programId={programId}
            tracks={tracks}
            exams={exams}
            exam={editing}
            hasPatterns={hasPatterns}
            onSaved={() => setEditing(null)}
          />
        ) : null}
      </Modal>
    </Step>
  );
}

function ExamForm({
  programId,
  tracks,
  exams,
  exam,
  hasPatterns,
  onSaved,
}: {
  programId: string;
  tracks: Track[];
  exams: ExamSettings[];
  exam: ExamSettings | null;
  hasPatterns: boolean;
  onSaved?: () => void;
}) {
  const [state, action, pending] = useActionState(async (prev: typeof EMPTY_FORM_STATE, form: FormData) => {
    const next = await saveExam(prev, form);
    if (next.notice && onSaved) {
      reportAction(next);
      onSaved();
    }
    return next;
  }, EMPTY_FORM_STATE);
  const [examType, setExamType] = useState<ExamSettings["examType"]>(exam?.examType ?? "remote");
  const trial = examType === "trial";
  const [count, setCount] = useState(String(exam?.questionCount ?? EXAM_DEFAULTS.questionCount));
  const f = state.fieldErrors;
  const p = exam ? `e-${exam.id}-` : "new-";
  // الشرط اختبارٌ له اجتياز: لا تجريبي.
  const others = exams.filter((x) => x.id !== exam?.id && x.examType !== "trial");

  return (
    <StepForm title={exam ? "الإعدادات" : "تعريف اختبار"} action={action} state={state}>
      <input type="hidden" name="programId" value={programId} />
      {exam ? <input type="hidden" name="examId" value={exam.id} /> : null}
      {exam ? <input type="hidden" name="examType" value={exam.examType} /> : null}

      {exam?.locked ? (
        <div className={styles.lockNote}>
          <p>
            <b>بدأ هذا الاختبار.</b> تغيير الاجتياز أو عدد الأسئلة أو الزمن أو المحكّمين أو الشروط أو نطاق الأسئلة أو توزيع
            الصعوبة يغيّر نتائج قائمة أو عدالة السحب بأثرٍ رجعي. والنافذة والمحاولات والاسم تُعدَّل بلا سبب.
          </p>
          <Field id={`${p}reason`} label="سبب التعديل الرجعي" hint="اتركه فارغاً إن لم تغيّر ما ذُكر. يُسجَّل في سجل التدقيق.">
            <Input id={`${p}reason`} name="overrideReason" />
          </Field>
        </div>
      ) : null}
      <Field id={`${p}name`} label="اسم الاختبار" required error={f?.name}>
        <Input id={`${p}name`} name="name" required defaultValue={exam?.name} />
      </Field>
      {exam ? null : (
        <Field id={`${p}type`} label="النوع" required hint="لا يتغيّر بعد التعريف.">
          <Select
            id={`${p}type`}
            name="examType"
            value={examType}
            onChange={(e) => setExamType(e.target.value as ExamSettings["examType"])}
          >
            <option value="remote">عن بعد</option>
            <option value="oral">شفهي حضوري</option>
            <option value="trial">تجريبي — بلا درجة، يختبره غيره على جواله</option>
          </Select>
        </Field>
      )}
      <Field id={`${p}stage`} label="المرحلة" required error={f?.stage}>
        <Select
          id={`${p}stage`}
          name="stage"
          key={examType}
          defaultValue={exam?.stage ?? (examType === "oral" ? "final" : "interim")}
        >
          {examType === "oral" ? null : <option value="interim">مرحلي</option>}
          {trial ? null : <option value="final">نهائي</option>}
        </Select>
      </Field>
      <Field id={`${p}track`} label="المسار" hint="فارغ = كل المسارات.">
        <Select id={`${p}track`} name="trackId" defaultValue={exam?.trackId ?? ""}>
          <option value="">كل المسارات</option>
          {tracks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
      </Field>

      {trial ? (
        // التجريبي (adr/0073): بلا شرطٍ ولا نسبة دخولٍ ولا اجتياز — أسئلته مما بلغه المشارك.
        <input type="hidden" name="passPercentage" value={0} />
      ) : (
      <>
      <Field id={`${p}entry`} label="نسبة الإنجاز اللازمة للدخول" hint="من الخطة. فارغ = بلا شرط." error={f?.entryPercentage}>
        <Input id={`${p}entry`} name="entryPercentage" type="number" min={0} max={100} step="any" numeric defaultValue={exam?.entryPercentage ?? ""} />
      </Field>
      <Field id={`${p}pre`} label="يُشترط اجتياز" hint="اختبارٌ قبله يجب اجتيازه." error={f?.prerequisiteExamId}>
        <Select id={`${p}pre`} name="prerequisiteExamId" defaultValue={exam?.prerequisiteExamId ?? ""}>
          <option value="">لا شيء</option>
          {others.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field id={`${p}pass`} label="نسبة الاجتياز" required error={f?.passPercentage}>
        <Input id={`${p}pass`} name="passPercentage" type="number" min={0} max={100} step="any" numeric required defaultValue={exam?.passPercentage ?? EXAM_DEFAULTS.passPercentage} />
      </Field>
      </>
      )}
      <Field id={`${p}count`} label="عدد الأسئلة" required error={f?.questionCount}>
        <Input id={`${p}count`} name="questionCount" type="number" min={1} numeric required value={count} onChange={(e) => setCount(e.target.value)} />
      </Field>
      <DifficultyFields prefix={p} exam={exam} count={Number(count)} hasPatterns={hasPatterns} error={f?.hardPct ?? f?.easyPct ?? f?.mediumPct} />

      {trial ? (
        <>
          <p className={styles.difficultyHint}>
            بلا وقتٍ ولا درجة: يختبره من يسلّمه المشارك جواله، ويعلّم أخطاءه بأسماء معايير الخصم. وأسئلته شفهية مما بلغه المشارك.
          </p>
          <Field id={`${p}attempts`} label="عدد المحاولات" required hint="تُحسب المحاولة من بدئها." error={f?.maxAttempts}>
            <Input id={`${p}attempts`} name="maxAttempts" type="number" min={1} max={10} numeric required defaultValue={exam?.maxAttempts ?? 3} />
          </Field>
          <Field id={`${p}opens`} label="يُفتح يوم" hint="بتوقيت الرياض. فارغ = مفتوح." error={f?.opensOn}>
            <Input id={`${p}opens`} name="opensOn" type="date" defaultValue={exam?.opensOn ?? ""} />
          </Field>
          <Field id={`${p}closes`} label="يُغلق آخر يوم" hint="المحاولة المفتوحة تُختم بالإغلاق." error={f?.closesOn}>
            <Input id={`${p}closes`} name="closesOn" type="date" defaultValue={exam?.closesOn ?? ""} />
          </Field>
        </>
      ) : examType === "remote" ? (
        <>
          <Field
            id={`${p}secs`}
            label="ثوانٍ لكل سؤال"
            required
            hint="وقت الاختبار كله = عدد الأسئلة × هذه الثواني، يبدأ من دخول المشارك ولا يتوقف."
            error={f?.secondsPerQuestion}
          >
            <Input id={`${p}secs`} name="secondsPerQuestion" type="number" min={1} numeric required defaultValue={exam?.secondsPerQuestion ?? EXAM_DEFAULTS.secondsPerQuestion} />
          </Field>
          {/* لا تخطّي منذ adr/0070: القيمة القائمة تُرسل كما هي فلا يتغيّر إعدادٌ مقفل. */}
          <input type="hidden" name="maxSkips" value={exam?.maxSkips ?? 0} />
          <Field id={`${p}attempts`} label="عدد المحاولات" required hint="المعتدّ أعلاها." error={f?.maxAttempts}>
            <Input id={`${p}attempts`} name="maxAttempts" type="number" min={1} max={10} numeric required defaultValue={exam?.maxAttempts ?? 1} />
          </Field>
          <Field
            id={`${p}scopeFrom`}
            label="الأسئلة من (٪ من المسار)"
            hint="فارغ = من أول المسار."
            error={f?.scopeFromPct}
          >
            <Input id={`${p}scopeFrom`} name="scopeFromPct" type="number" min={0} max={100} step="any" numeric defaultValue={exam?.scopeFromPct ?? ""} />
          </Field>
          <Field
            id={`${p}scopeTo`}
            label="إلى (٪ من المسار)"
            hint="فارغ = نسبة الدخول. ولا يُسأل المشارك عمّا لم يبلغه."
            error={f?.scopeToPct}
          >
            <Input id={`${p}scopeTo`} name="scopeToPct" type="number" min={0} max={100} step="any" numeric defaultValue={exam?.scopeToPct ?? ""} />
          </Field>
          <Field id={`${p}opens`} label="يُفتح يوم" hint="بتوقيت الرياض. فارغ = مفتوح." error={f?.opensOn}>
            <Input id={`${p}opens`} name="opensOn" type="date" defaultValue={exam?.opensOn ?? ""} />
          </Field>
          <Field id={`${p}closes`} label="يُغلق آخر يوم" error={f?.closesOn}>
            <Input id={`${p}closes`} name="closesOn" type="date" defaultValue={exam?.closesOn ?? ""} />
          </Field>
        </>
      ) : (
        <>
          <Field
            id={`${p}elig`}
            label="يُحتسب الإنجاز حتى نهاية يوم"
            hint="بتوقيت الرياض. لا يُحسم الفرز قبله ولا بلا تحديده."
            error={f?.eligibilityOn}
          >
            <Input id={`${p}elig`} name="eligibilityOn" type="date" defaultValue={exam?.eligibilityOn ?? ""} />
          </Field>
          <fieldset className={styles.difficulty}>
            <legend className={styles.difficultyLegend}>عدد الأسئلة بالمسار</legend>
            <p className={styles.difficultyHint}>فارغ = «عدد الأسئلة» أعلاه. ويُقفل مع عدد الأسئلة عند أول إسناد.</p>
            {f?.trackCounts ? (
              <p className={styles.error} role="alert">
                {f.trackCounts}
              </p>
            ) : null}
            <div className={styles.pcts}>
            {tracks.map((t) => (
              <Field key={t.id} id={`${p}tc-${t.id}`} label={t.name}>
                <Input
                  id={`${p}tc-${t.id}`}
                  name={`trackCount:${t.id}`}
                  type="number"
                  min={1}
                  max={100}
                  numeric
                  defaultValue={exam?.trackCounts[t.id] ?? ""}
                />
              </Field>
            ))}
            </div>
          </fieldset>
          <Field id={`${p}judges`} label="عدد المحكّمين في اللجنة" required error={f?.judgeCount}>
            <Input id={`${p}judges`} name="judgeCount" type="number" min={1} numeric required defaultValue={exam?.judgeCount ?? EXAM_DEFAULTS.judgeCount} />
          </Field>
          <Field id={`${p}award`} label="نسبة أهلية الجائزة" required error={f?.awardPercentage}>
            <Input id={`${p}award`} name="awardPercentage" type="number" min={0} max={100} step="any" numeric required defaultValue={exam?.awardPercentage ?? EXAM_DEFAULTS.awardPercentage} />
          </Field>
        </>
      )}

      <FormActions>
        <Button type="submit" variant="primary" pending={pending}>
          {exam ? "احفظ الإعدادات" : "عرّف الاختبار"}
        </Button>
      </FormActions>
      <Messages state={state} />
    </StepForm>
  );
}

/**
 * «توزيع الصعوبة» (`adr/0069`): ثلاث خانات بحجمٍ واحد، ومعاينة الحصص من نظيرة
 * `fn_difficulty_quotas` — والقاعدة مصدر الحقيقة. وبلا أنماطٍ لا معنى للتوزيع،
 * فتُعطَّل الخانات إلا أن تكون فيها قيمٌ محفوظة (فلا يمحوها حفظٌ لاحق بصمت).
 */
function DifficultyFields({
  prefix,
  exam,
  count,
  hasPatterns,
  error,
}: {
  prefix: string;
  exam: ExamSettings | null;
  count: number;
  hasPatterns: boolean;
  error?: string;
}) {
  const [pcts, setPcts] = useState({
    easy: exam?.easyPct?.toString() ?? "",
    medium: exam?.mediumPct?.toString() ?? "",
    hard: exam?.hardPct?.toString() ?? "",
  });
  const saved = exam !== null && exam.easyPct !== null;
  const off = !hasPatterns && !saved;
  const filled = [pcts.easy, pcts.medium, pcts.hard].filter((v) => v.trim() !== "");
  const quotas =
    filled.length === 3 ? difficultyQuotas(count, Number(pcts.easy), Number(pcts.medium), Number(pcts.hard)) : null;
  const sum = filled.reduce((a, v) => a + Number(v), 0);

  let preview: string;
  if (off) preview = "أضِف أنماط الأسئلة أولاً — بلا أنماطٍ يُسحب الاختبار بلا توزيع.";
  else if (filled.length === 0) preview = "بلا توزيع: يُسحب كما كان.";
  else if (filled.length === 3 && sum === 100 && !(count > 0)) preview = "اكتب عدد الأسئلة لتُرى الحصص.";
  else if (quotas) preview = `${formatNumber(count)} سؤالاً ⟵ ${quotasText(quotas)}`;
  else if (filled.length === 3) preview = `المجموع ${formatNumber(sum)} — يلزم 100.`;
  else preview = "املأ النسب الثلاث.";

  return (
    <fieldset className={styles.difficulty} disabled={off}>
      <legend className={styles.difficultyLegend}>
        توزيع الصعوبة <span className={styles.difficultyHint}>مجموعها 100 — اتركها فارغة ليُسحب بلا توزيع.</span>
      </legend>
      <div className={styles.pcts}>
        {(["easy", "medium", "hard"] as const).map((level) => (
          <Field key={level} id={`${prefix}${level}Pct`} label={`${DIFFICULTY[level]} ٪`}>
            <Input
              id={`${prefix}${level}Pct`}
              name={`${level}Pct`}
              type="number"
              min={0}
              max={100}
              step={1}
              numeric
              value={pcts[level]}
              onChange={(e) => setPcts((all) => ({ ...all, [level]: e.target.value }))}
            />
          </Field>
        ))}
      </div>
      <p className={quotas || filled.length === 0 ? styles.difficultyPreview : styles.error} aria-live="polite">
        {preview}
      </p>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

// ══ ٢ · معايير الخصم ══

function CriteriaStep({ programId, criteria }: { programId: string; criteria: CriterionRow[] }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(addCriterion, EMPTY_FORM_STATE);
  const [busy, start] = useTransition();
  const [editing, setEditing] = useState<CriterionRow | null>(null);

  const run = (job: () => Promise<typeof EMPTY_FORM_STATE>) =>
    start(async () => {
      reportAction(await job());
      router.refresh();
    });

  const columns: Column<CriterionRow>[] = [
    { key: "label", header: "المعيار", primary: true, render: (c) => c.label },
    { key: "value", header: "الخصم", align: "end", render: (c) => (c.zeroes ? "نصيب الحديث" : `−${formatNumber(c.value)}`) },
    { key: "description", header: "الوصف للمحكّم", render: (c) => c.description ?? "—" },
    {
      key: "actions",
      header: "",
      align: "end",
      render: (c) => {
        const i = criteria.findIndex((x) => x.id === c.id);
        return (
          <span className={styles.rowActions}>
            <Button
              aria-label={`تقديم ${c.label}`}
              disabled={busy || i === 0}
              onClick={() => run(() => moveCriterion(programId, c.id, "up"))}
            >
              <ChevronUp size={14} aria-hidden />
            </Button>
            <Button
              aria-label={`تأخير ${c.label}`}
              disabled={busy || i === criteria.length - 1}
              onClick={() => run(() => moveCriterion(programId, c.id, "down"))}
            >
              <ChevronDown size={14} aria-hidden />
            </Button>
            <Button onClick={() => setEditing(c)} aria-label={`تعديل ${c.label}`}>
              تعديل
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              aria-label={`حذف ${c.label}`}
              onClick={() => run(() => archiveCriterion(programId, c.id))}
            >
              حذف
            </Button>
          </span>
        );
      },
    },
  ];

  return (
    <Step
      n={2}
      title="معايير الخصم"
      why="المحكّم لا يكتب درجة: يعلّم على المعيار الذي وقع، فتُخصم قيمته من درجة السؤال."
      done={criteria.length > 0}
      state={<span>{criteria.length === 0 ? "لا معايير بعد." : `${formatNumber(criteria.length)} معايير`}</span>}
    >
      {criteria.length > 0 ? (
        <DataTable
          columns={columns}
          rows={criteria}
          rowKey={(c) => c.id}
          total={criteria.length}
          page={1}
          pageSize={Math.max(criteria.length, 1)}
          searchable={false}
          empty={{ title: "لا معايير", body: "" }}
        />
      ) : (
        <Muted>أضِف ما يُخصم عليه: تردّد، إبدال كلمة، انقطاع، تنبيه.</Muted>
      )}

      <StepForm title="أضِف معياراً" action={action} state={state}>
        <input type="hidden" name="programId" value={programId} />
        <CriterionFields prefix="crit" errors={state.fieldErrors} />
        <FormActions>
          <Button type="submit" pending={pending}>
            أضِف
          </Button>
        </FormActions>
        <Messages state={state} />
      </StepForm>

      <Modal open={editing !== null} title={`تعديل ${editing?.label ?? ""}`} onClose={() => setEditing(null)}>
        {editing ? (
          <CriterionEdit key={editing.id} programId={programId} criterion={editing} onSaved={() => setEditing(null)} />
        ) : null}
      </Modal>
    </Step>
  );
}

function CriterionFields({
  prefix,
  criterion,
  errors,
}: {
  prefix: string;
  criterion?: CriterionRow;
  errors?: Record<string, string>;
}) {
  return (
    <>
      <Field id={`${prefix}Label`} label="المعيار" required error={errors?.label}>
        <Input id={`${prefix}Label`} name="label" required placeholder="تردّد" defaultValue={criterion?.label} />
      </Field>
      <Field id={`${prefix}Value`} label="قيمة الخصم" required error={errors?.deductionValue}>
        <Input
          id={`${prefix}Value`}
          name="deductionValue"
          type="number"
          min={0.25}
          step="0.25"
          numeric
          required
          defaultValue={criterion?.value ?? 0.5}
        />
      </Field>
      <Field
        id={`${prefix}Zeroes`}
        label="يخصم الحديث المنسي كله"
        hint="مثل «لم يحفظ»: يُخصم نصيب الحديث من درجة السؤال مهما كانت القيمة، والسؤال كله إن كان حديثاً واحداً. وفي التجريبي يُعرض للمراجعة أيضاً."
      >
        <input id={`${prefix}Zeroes`} name="zeroes" type="checkbox" defaultChecked={criterion?.zeroes ?? false} />
      </Field>
      <Field
        id={`${prefix}Desc`}
        label="الوصف للمحكّم"
        hint="متى يُعلَّم عليه — يراه المحكّم في ورقته. حتى 300 حرف."
        span="full"
        error={errors?.description}
      >
        <Textarea id={`${prefix}Desc`} name="description" rows={2} maxLength={300} defaultValue={criterion?.description ?? ""} />
      </Field>
    </>
  );
}

/** الاسم والقيمة يُعدَّلان ما لم يُخصم بالمعيار، والوصف دائماً — والقاعدة تقول إن رفضت. */
function CriterionEdit({
  programId,
  criterion,
  onSaved,
}: {
  programId: string;
  criterion: CriterionRow;
  onSaved: () => void;
}) {
  const [state, action, pending] = useActionState(async (prev: typeof EMPTY_FORM_STATE, form: FormData) => {
    const next = await updateCriterion(prev, form);
    if (next.notice) {
      reportAction(next);
      onSaved();
    }
    return next;
  }, EMPTY_FORM_STATE);
  return (
    <StepForm title="المعيار" action={action} state={state}>
      <input type="hidden" name="programId" value={programId} />
      <input type="hidden" name="criterionId" value={criterion.id} />
      <CriterionFields prefix={`c-${criterion.id}-`} criterion={criterion} errors={state.fieldErrors} />
      <FormActions>
        <Button type="submit" variant="primary" pending={pending}>
          احفظ المعيار
        </Button>
      </FormActions>
      <Messages state={state} />
    </StepForm>
  );
}

// ══ ٣ · أنماط الأسئلة ══

function PatternsStep({
  programId,
  patterns,
  locked,
}: {
  programId: string;
  patterns: PatternRow[];
  locked: boolean;
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [editing, setEditing] = useState<PatternRow | "new" | null>(null);

  const run = (job: () => Promise<typeof EMPTY_FORM_STATE>) =>
    start(async () => {
      reportAction(await job());
      router.refresh();
    });

  const columnsFor = (group: PatternRow[]): Column<PatternRow>[] => [
    { key: "name", header: "النمط", primary: true, render: (pt) => pt.name },
    { key: "questions", header: "الأسئلة", align: "end", render: (pt) => formatNumber(pt.questions) },
    {
      key: "opening",
      header: "خصم الفتح",
      align: "end",
      render: (pt) => (pt.openingDeduction === null ? "بلا خصم" : formatNumber(pt.openingDeduction)),
    },
    {
      key: "actions",
      header: "",
      align: "end",
      render: (pt) => {
        const i = group.findIndex((x) => x.id === pt.id);
        const lockHint = locked ? " — بدأ اختبارٌ موزَّع: غيّر الترتيب من «تعديل» بسبب" : "";
        return (
          <span className={styles.rowActions}>
            <Button
              aria-label={`تقديم ${pt.name}${lockHint}`}
              title={locked ? "بدأ اختبارٌ موزَّع — غيّر الترتيب من «تعديل» بسببٍ يُسجَّل" : undefined}
              disabled={busy || locked || i === 0}
              onClick={() => run(() => movePattern(programId, pt.id, "up"))}
            >
              <ChevronUp size={14} aria-hidden />
            </Button>
            <Button
              aria-label={`تأخير ${pt.name}${lockHint}`}
              title={locked ? "بدأ اختبارٌ موزَّع — غيّر الترتيب من «تعديل» بسببٍ يُسجَّل" : undefined}
              disabled={busy || locked || i === group.length - 1}
              onClick={() => run(() => movePattern(programId, pt.id, "down"))}
            >
              <ChevronDown size={14} aria-hidden />
            </Button>
            <Button onClick={() => setEditing(pt)} aria-label={`تعديل ${pt.name}`}>
              تعديل
            </Button>
            <Button
              variant="danger"
              disabled={busy || pt.questions > 0}
              title={pt.questions > 0 ? "عليه أسئلة — انقلها إلى نمطٍ آخر أو أرشفها أولاً" : undefined}
              aria-label={`أرشف النمط ${pt.name}${pt.questions > 0 ? " — عليه أسئلة، انقلها أولاً" : ""}`}
              onClick={() => run(() => archivePattern(programId, pt.id))}
            >
              أرشف النمط
            </Button>
          </span>
        );
      },
    },
  ];

  return (
    <Step
      n={3}
      title="أنماط الأسئلة"
      why="الصعوبة صفة النمط: به يُسحب كل اختبارٍ بتوزيعٍ ثابت، فلا يقع مشاركٌ على أسئلةٍ كلها سهلة وآخر على صعبة."
      done={patterns.length > 0}
      state={<span>{patterns.length === 0 ? "لا أنماط — يُسحب كل اختبار بلا توزيع." : `${formatNumber(patterns.length)} أنماط`}</span>}
    >
      {locked ? (
        <div className={styles.lockNote}>
          <p>
            <b>بدأ اختبارٌ موزَّع في البرنامج.</b> تغيير صعوبة النمط أو ترتيبه يغيّر عدالة السحب، فيُعدَّل رجعياً بسببٍ يُسجَّل
            من «تعديل». والاسم حرّ.
          </p>
        </div>
      ) : null}

      {patterns.length === 0 ? (
        <Muted>لا أنماط — يُسحب كل اختبار بلا توزيع.</Muted>
      ) : (
        LEVELS.map((level) => {
          const group = patterns.filter((pt) => pt.difficulty === level);
          return (
            <section key={level} className={styles.patternGroup} aria-label={`أنماط ${DIFFICULTY[level]}`}>
              <h4 className={styles.patternGroupTitle}>
                {DIFFICULTY[level]} · {formatNumber(group.length)}
                <span className={styles.difficultyHint}> الأعلى أصعب، وإليه تذهب زيادة القسمة.</span>
              </h4>
              {group.length > 0 ? (
                <DataTable
                  columns={columnsFor(group)}
                  rows={group}
                  rowKey={(pt) => pt.id}
                  total={group.length}
                  page={1}
                  pageSize={Math.max(group.length, 1)}
                  searchable={false}
                  empty={{ title: "", body: "" }}
                />
              ) : (
                <Muted>لا أنماط {DIFFICULTY[level]}ة.</Muted>
              )}
            </section>
          );
        })
      )}

      <div className={styles.bankBar}>
        <Button variant="primary" onClick={() => setEditing("new")}>
          أضِف نمطاً
        </Button>
      </div>

      <Modal
        open={editing !== null}
        title={editing === "new" ? "نمط جديد" : `تعديل ${editing?.name ?? ""}`}
        onClose={() => setEditing(null)}
      >
        {editing ? (
          <PatternForm
            key={editing === "new" ? "new" : editing.id}
            programId={programId}
            pattern={editing === "new" ? null : editing}
            groupSize={(d) => patterns.filter((pt) => pt.difficulty === d && (editing === "new" || pt.id !== editing.id)).length}
            position={editing === "new" ? 0 : patterns.filter((pt) => pt.difficulty === editing.difficulty).findIndex((pt) => pt.id === editing.id) + 1}
            locked={locked}
            onSaved={() => setEditing(null)}
          />
        ) : null}
      </Modal>
    </Step>
  );
}

function PatternForm({
  programId,
  pattern,
  groupSize,
  position,
  locked,
  onSaved,
}: {
  programId: string;
  pattern: PatternRow | null;
  /** عدد أنماط صعوبةٍ سوى هذا — حدّ «الترتيب» في التعديل الرجعي. */
  groupSize: (d: Difficulty) => number;
  position: number;
  locked: boolean;
  onSaved: () => void;
}) {
  const [state, action, pending] = useActionState(async (prev: typeof EMPTY_FORM_STATE, form: FormData) => {
    const next = await savePattern(prev, form);
    if (next.notice) {
      reportAction(next);
      onSaved();
    }
    return next;
  }, EMPTY_FORM_STATE);
  const [difficulty, setDifficulty] = useState<Difficulty>(pattern?.difficulty ?? "medium");
  const [pos, setPos] = useState(String(position || 1));
  const [opening, setOpening] = useState(pattern?.openingDeduction === null || !pattern ? "" : String(pattern.openingDeduction));
  const f = state.fieldErrors;
  const p = pattern ? `pt-${pattern.id}-` : "pt-new-";
  const override = pattern !== null && locked;
  const openingValue = opening.trim() === "" ? null : Number(opening);
  const changed =
    override &&
    (difficulty !== pattern.difficulty || Number(pos) !== position || openingValue !== pattern.openingDeduction);

  return (
    <StepForm title={pattern ? "النمط" : "نمط جديد"} action={action} state={state}>
      <input type="hidden" name="programId" value={programId} />
      {pattern ? <input type="hidden" name="patternId" value={pattern.id} /> : null}
      <Field id={`${p}name`} label="اسم النمط" required error={f?.name}>
        <Input id={`${p}name`} name="name" required maxLength={60} defaultValue={pattern?.name} placeholder="ما بعده (حديث)" />
      </Field>
      <Field
        id={`${p}difficulty`}
        label="الصعوبة"
        required
        hint={pattern && !locked ? "تغييرها ينقله إلى آخر أنماط صعوبته الجديدة." : undefined}
        error={f?.difficulty}
      >
        <Select
          id={`${p}difficulty`}
          name="difficulty"
          value={difficulty}
          onChange={(e) => {
            const next = e.target.value as Difficulty;
            setDifficulty(next);
            // صعوبةٌ أخرى: آخر أنماطها، والعودة إلى الأصل ترجع ترتيبه.
            setPos(String(pattern && next === pattern.difficulty ? position : groupSize(next) + 1));
          }}
        >
          {LEVELS.map((level) => (
            <option key={level} value={level}>
              {DIFFICULTY[level]}
            </option>
          ))}
        </Select>
      </Field>
      <Field
        id={`${p}opening`}
        label="خصم الفتح لكل حديث"
        hint="إذا فتح المحكّم على المشارك حديثاً خُصم هذا من درجة السؤال. اتركه فارغاً إن كان الفتح في هذا النمط بلا خصم."
        error={f?.openingDeduction}
      >
        <Input
          id={`${p}opening`}
          name="openingDeduction"
          type="number"
          min={0}
          max={10}
          step={0.25}
          numeric
          value={opening}
          onChange={(e) => setOpening(e.target.value)}
        />
      </Field>
      {override ? (
        <div className={styles.lockNote}>
          <p>
            <b>بدأ اختبارٌ موزَّع.</b> تغيير الصعوبة أو الترتيب أو خصم الفتح تعديلٌ رجعي يُسجَّل بسببه.
          </p>
          <Field
            id={`${p}position`}
            label="الترتيب داخل الصعوبة"
            hint={`من 1 (الأصعب) إلى ${formatNumber(groupSize(difficulty) + 1)}.`}
            error={f?.position}
          >
            <Input
              id={`${p}position`}
              name="position"
              type="number"
              min={1}
              max={groupSize(difficulty) + 1}
              numeric
              value={pos}
              onChange={(e) => setPos(e.target.value)}
            />
          </Field>
          <Field
            id={`${p}reason`}
            label="سبب التعديل الرجعي"
            required={changed}
            hint="يُسجَّل في سجل التدقيق. اتركه فارغاً إن غيّرت الاسم وحده."
            error={f?.overrideReason}
          >
            <Input id={`${p}reason`} name={changed ? "overrideReason" : undefined} required={changed} />
          </Field>
        </div>
      ) : null}
      <FormActions>
        <Button type="submit" variant="primary" pending={pending}>
          {pattern ? "احفظ النمط" : "أضِف النمط"}
        </Button>
      </FormActions>
      <Messages state={state} />
    </StepForm>
  );
}

// ══ ٤ · بنك الأسئلة ══

function downloadTemplate(patterns: PatternRow[]) {
  const url = URL.createObjectURL(new Blob([bankTemplateCsv(patterns)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "قالب-بنك-الأسئلة.csv";
  a.click();
  URL.revokeObjectURL(url);
}

function BankStep({
  programId,
  tracks,
  patterns,
  questions,
  total,
  page,
  lastUnit,
  coverage,
}: {
  programId: string;
  tracks: Track[];
  patterns: PatternRow[];
  questions: QuestionRow[];
  total: number;
  page: number;
  lastUnit: number;
  coverage: CoverageRow[];
}) {
  const short = coverage.filter((c) => c.available < c.needed).length;
  const router = useRouter();
  const [editing, setEditing] = useState<QuestionRow | "new" | null>(null);
  const [archiving, setArchiving] = useState<QuestionRow | null>(null);
  const [busy, start] = useTransition();

  const archive = (q: QuestionRow) =>
    start(async () => {
      reportAction(await archiveQuestion(programId, q.id));
      setArchiving(null);
      router.refresh();
    });

  const columns: Column<QuestionRow>[] = [
    {
      key: "text",
      header: "السؤال",
      primary: true,
      render: (q) => (
        <>
          {q.parentId ? (
            <span className={styles.tag} title={q.parentText ? `يتبع: ${q.parentText}` : "أصله مؤرشف — لا يُسحب"}>
              تابع
            </span>
          ) : null}
          {q.text}
        </>
      ),
    },
    { key: "unit", header: "الوحدة", align: "end", render: (q) => formatNumber(q.unit) },
    { key: "usage", header: "الاستعمال", render: (q) => USAGE[q.usage] },
    { key: "type", header: "النوع", render: (q) => QUESTION_TYPE[q.type] },
    ...(patterns.length > 0
      ? [
          {
            key: "pattern",
            header: "النمط",
            render: (q: QuestionRow) => {
              const pt = patterns.find((x) => x.id === q.patternId);
              return pt ? `${pt.name} · ${DIFFICULTY[pt.difficulty]}` : "بلا نمط";
            },
          },
        ]
      : []),
    { key: "track", header: "المسار", render: (q) => tracks.find((t) => t.id === q.trackId)?.name ?? "عام" },
    { key: "score", header: "الدرجة", align: "end", render: (q) => formatNumber(q.score) },
    {
      key: "actions",
      header: "",
      align: "end",
      render: (q) => (
        <span className={styles.rowActions}>
          <Button onClick={() => setEditing(q)} aria-label={`تعديل السؤال: ${q.text}`}>
            تعديل
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            aria-label={`أرشفة السؤال: ${q.text}`}
            onClick={() => (q.children > 0 ? setArchiving(q) : archive(q))}
          >
            أرشفة
          </Button>
        </span>
      ),
    },
  ];

  return (
    <Step
      n={4}
      title="بنك الأسئلة"
      why="منه يُسحب الاختبار المرحلي عن بعد بخياراته، والنهائي شفهياً بلا خيارات — والمحكّم يرى الجواب."
      done={total > 0 && short === 0}
      state={
        <span>
          {total === 0 ? "البنك فارغ." : `${formatNumber(total)} سؤالاً`}
          {short > 0 ? ` · ${formatNumber(short)} مسارات ناقصة` : ""}
        </span>
      }
    >
      {coverage.length > 0 ? (
        <div className={styles.coverage}>
          <p className={styles.coverageTitle}>ما يكفي كل مسار — من نطاق أسئلة الاختبار</p>
          <p className={styles.coverageNote}>
            المطلوب للاختبار عن بعد: أسئلة المحاولة مضروبةً في عدد المحاولات — فلا يتكرر سؤالٌ على
            المشارك حتى يرى النطاق كله. وما دونه يُكمَل بالأقل ظهوراً له.
          </p>
          <ul className={styles.coverageList}>
            {coverage.map((c) => (
              <li key={c.key} className={c.available < c.needed ? styles.short : styles.enough}>
                {c.examName} · {c.trackName}: {formatNumber(c.available)} صالحاً في نطاقٍ من {formatNumber(c.scopeUnits)} وحدة
                — المطلوب {formatNumber(c.needed)} لكل المحاولات بلا تكرار
                {c.available < c.needed ? ` (ينقص ${formatNumber(c.needed - c.available)})` : ""}
                {patterns.length > 0 ? <LevelLine row={c} /> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className={styles.bankBar}>
        <Button variant="primary" onClick={() => setEditing("new")}>
          أضِف سؤالاً
        </Button>
        <Button onClick={() => downloadTemplate(patterns)}>نزّل القالب</Button>
      </div>

      <ImportBox programId={programId} tracks={tracks} patterns={patterns} />

      <DataTable
        columns={columns}
        rows={questions}
        rowKey={(q) => q.id}
        total={total}
        page={page}
        searchPlaceholder="ابحث في نصّ السؤال"
        empty={{ title: "لا أسئلة", body: "أضِف سؤالاً، أو نزّل القالب واملأه ثم استورده." }}
      />

      <Modal
        open={editing !== null}
        title={editing === "new" ? "سؤال جديد" : "تعديل السؤال"}
        onClose={() => setEditing(null)}
      >
        {editing ? (
          <QuestionForm
            key={editing === "new" ? "new" : editing.id}
            programId={programId}
            tracks={tracks}
            patterns={patterns}
            question={editing === "new" ? null : editing}
            lastUnit={lastUnit}
            onSaved={() => {
              setEditing(null);
              router.refresh();
            }}
          />
        ) : null}
      </Modal>

      <Modal open={archiving !== null} title="أرشفة سؤالٍ له توابع" onClose={() => setArchiving(null)}>
        {archiving ? (
          <>
            <p>
              له {formatNumber(archiving.children)} تابع لن يُسحب بعده حتى تربطه بأصلٍ آخر. والأرشفة لا تمسّ ما سبق من
              محاولات.
            </p>
            <FormActions>
              <Button variant="danger" pending={busy} onClick={() => archive(archiving)}>
                أرشف السؤال
              </Button>
              <Button onClick={() => setArchiving(null)}>تراجع</Button>
            </FormActions>
          </>
        ) : null}
      </Modal>
    </Step>
  );
}

/**
 * التغطية بالمستوى (`adr/0069`): ما في النطاق مقابل حصة كل مستوى في المحاولات.
 * وما بلا نمط يُكمَل منه آخراً، والتابع بلا أصلٍ في النطاق لا يُسحب.
 */
function LevelLine({ row }: { row: CoverageRow }) {
  const distributed = row.levels.some((l) => l.needed !== null);
  const parts = row.levels
    .filter((l) => distributed || l.available > 0)
    .map((l) => {
      const short = l.needed !== null && l.available < l.needed;
      return (
        <span key={l.level} className={short ? styles.short : undefined}>
          {DIFFICULTY[l.level]} {formatNumber(l.available)}
          {l.needed !== null ? ` من ${formatNumber(l.needed)}` : ""}
          {short ? (
            <>
              {" "}
              (<a href="#bankFile">ينقص {formatNumber(l.needed! - l.available)}</a>)
            </>
          ) : null}
        </span>
      );
    });
  if (row.untagged > 0) parts.push(<span key="untagged">بلا نمط {formatNumber(row.untagged)}</span>);
  if (row.orphans > 0) {
    parts.push(
      <span key="orphans" className={styles.short}>
        توابع بلا أصل {formatNumber(row.orphans)}
      </span>,
    );
  }
  if (parts.length === 0) return null;
  return (
    <span className={styles.levelLine}>
      {parts.flatMap((part, i) => (i === 0 ? [part] : [<span key={`sep-${i}`}> · </span>, part]))}
      {distributed ? null : <span className={styles.coverageNote}> — بلا توزيع</span>}
    </span>
  );
}

function ImportBox({ programId, tracks, patterns }: { programId: string; tracks: Track[]; patterns: PatternRow[] }) {
  const router = useRouter();
  const [rows, setRows] = useState<BankRow[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, start] = useTransition();

  async function read(file: File) {
    setRows(null);
    setErrors([]);
    try {
      const parsed = parseBankTable(await readTableFile(file), tracks, patterns);
      if (parsed.ok) setRows(parsed.rows);
      else setErrors(parsed.errors);
    } catch {
      setErrors([READ_FILE_ERROR]);
    }
  }

  return (
    <div className={styles.import}>
      <Field
        id="bankFile"
        label="استورد ملف أسئلة"
        hint={
          patterns.length > 0
            ? "من القالب، بصيغة xlsx أو csv. النمط باسمه، والأصل بمعرّفٍ تكتبه في الملف نفسه. الملف كلّه أو لا شيء."
            : "من القالب، بصيغة xlsx أو csv. الملف كلّه أو لا شيء."
        }
      >
        <Input
          id="bankFile"
          type="file"
          accept=".xlsx,.csv"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void read(file);
          }}
        />
      </Field>
      {errors.length > 0 ? (
        <ul className={styles.errors} role="alert">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      {rows ? (
        <FormActions>
          <Button
            variant="primary"
            pending={pending}
            onClick={() =>
              start(async () => {
                const result = await importQuestions(programId, rows);
                reportAction(result);
                if (!result.error) {
                  setRows(null);
                  router.refresh();
                }
              })
            }
          >
            استورد {formatNumber(rows.length)} سؤالاً
          </Button>
        </FormActions>
      ) : null}
    </div>
  );
}

const EMPTY_OPTIONS = ["", "", "", ""].map((text) => ({ text, correct: false }));

function QuestionForm({
  programId,
  tracks,
  patterns,
  question,
  lastUnit,
  onSaved,
}: {
  programId: string;
  tracks: Track[];
  patterns: PatternRow[];
  question: QuestionRow | null;
  lastUnit: number;
  onSaved: () => void;
}) {
  const [usage, setUsage] = useState<BankUsage>(question?.usage ?? "remote");
  const [type, setType] = useState<BankRow["type"]>(question?.type ?? "single");
  const oral = usage === "oral";
  const [options, setOptions] = useState(
    question && question.type !== "true_false"
      ? [...question.options, ...EMPTY_OPTIONS].slice(0, Math.max(4, question.options.length))
      : EMPTY_OPTIONS,
  );
  const [tf, setTf] = useState<"صح" | "خطأ">(
    question?.type === "true_false" && question.options.find((o) => o.correct)?.text === "خطأ" ? "خطأ" : "صح",
  );
  // أصلٌ مؤرشف لا يُعرض مختاراً: الحفظ مربوطاً به يُرفض، فيُنبَّه ويُفكّ الربط ما لم يُختر غيره.
  const orphan = Boolean(question?.parentId) && question?.parentText === null;
  const [parent, setParent] = useState<{ id: string; text: string } | null>(
    question?.parentId && question.parentText !== null ? { id: question.parentId, text: question.parentText } : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function setOption(i: number, patch: Partial<{ text: string; correct: boolean }>) {
    setOptions((all) =>
      all.map((o, k) => {
        if (k === i) return { ...o, ...patch };
        // المفرد صحيحه واحد: اختيار صحيحٍ يُلغي ما سواه.
        if (patch.correct && type === "single") return { ...o, correct: false };
        return o;
      }),
    );
  }

  function submit(form: FormData) {
    setError(null);
    const kind: BankRow["type"] = oral ? "open" : type === "open" ? "single" : type;
    const row: BankRow = {
      track_id: String(form.get("trackId") ?? "") || null,
      usage,
      unit_sequence: Number(form.get("unit")),
      text: String(form.get("text") ?? "").trim(),
      type: kind,
      score: Number(form.get("score")) || 1,
      answer: String(form.get("answer") ?? "").trim(),
      ...(kind === "true_false" ? { tf_answer: tf } : {}),
      options: kind === "true_false" || kind === "open" ? [] : options.filter((o) => o.text.trim() !== ""),
      pattern_id: String(form.get("patternId") ?? "") || null,
      parent_question_id: parent?.id ?? null,
    };
    start(async () => {
      const result = await saveQuestion(programId, question?.id ?? null, row);
      if (result.error) setError(result.error);
      else {
        reportAction(result);
        onSaved();
      }
    });
  }

  return (
    <form action={submit} className={styles.questionForm}>
      <Field id="qText" label="السؤال" required>
        <Textarea id="qText" name="text" required rows={3} defaultValue={question?.text} />
      </Field>
      <Field id="qUnit" label="رقم الوحدة" required hint={lastUnit ? `من 1 إلى ${formatNumber(lastUnit)} — منها يتحدّد من يُسأل.` : undefined}>
        <Input id="qUnit" name="unit" type="number" min={1} max={lastUnit || undefined} numeric required defaultValue={question?.unit || ""} />
      </Field>
      <Field id="qTrack" label="المسار" hint="فارغ = عامّ لكل المسارات.">
        <Select id="qTrack" name="trackId" defaultValue={question?.trackId ?? ""}>
          <option value="">عامّ</option>
          {tracks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field
        id="qUsage"
        label="الاستعمال"
        required
        hint={
          usage === "both"
            ? "«كلاهما» لسؤالٍ يُفهم بلا خياراته — المحكّم يقرؤه شفهياً كما هو."
            : oral
              ? "سؤالٌ مفتوح يُجاب من الحفظ، والمحكّم يرى جوابه."
              : "للاختبار المرحلي بخياراته."
        }
      >
        <Select id="qUsage" value={usage} onChange={(e) => setUsage(e.target.value as BankUsage)}>
          <option value="remote">عن بعد — المرحلي</option>
          <option value="oral">شفهي — النهائي</option>
          <option value="both">كلاهما</option>
        </Select>
      </Field>
      {oral ? null : (
      <Field id="qType" label="النوع" required>
        <Select id="qType" value={type} onChange={(e) => setType(e.target.value as BankRow["type"])}>
          <option value="single">مفرد — جوابٌ صحيح واحد</option>
          <option value="multiple">متعدد — جوابٌ صحيح أو أكثر</option>
          {usage === "remote" ? <option value="true_false">صح وخطأ</option> : null}
        </Select>
      </Field>
      )}
      {patterns.length > 0 ? (
        <Field id="qPattern" label="النمط" hint="منه صعوبة السؤال. ولا يراه المشارك.">
          <Select id="qPattern" name="patternId" defaultValue={question?.patternId ?? ""}>
            <option value="">بلا نمط</option>
            {LEVELS.flatMap((level) =>
              patterns
                .filter((pt) => pt.difficulty === level)
                .map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.name} · {DIFFICULTY[level]}
                  </option>
                )),
            )}
          </Select>
        </Field>
      ) : null}
      {question && question.children > 0 ? (
        <p className={styles.coverageNote}>
          لهذا السؤال {formatNumber(question.children)} تابع — فلا يصير تابعاً لغيره.
        </p>
      ) : (
        <>
          {orphan && !parent ? (
            <p className={styles.error} role="alert">
              أصل هذا السؤال مؤرشف، فلا يُسحب. اختر له أصلاً آخر، أو احفظه بلا أصل.
            </p>
          ) : null}
          <ParentPicker programId={programId} exceptId={question?.id ?? null} value={parent} onChange={setParent} />
        </>
      )}
      <Field id="qScore" label="الدرجة" required>
        <Input id="qScore" name="score" type="number" min={0.25} step="0.25" numeric required defaultValue={question?.score ?? 1} />
      </Field>

      {oral ? null : type === "true_false" && usage === "remote" ? (
        <Field id="qTf" label="الجواب الصحيح" required>
          <Select id="qTf" value={tf} onChange={(e) => setTf(e.target.value as "صح" | "خطأ")}>
            <option value="صح">صح</option>
            <option value="خطأ">خطأ</option>
          </Select>
        </Field>
      ) : (
        <fieldset className={styles.options}>
          <legend>الخيارات — علّم الصحيح</legend>
          {options.map((o, i) => (
            <div key={i} className={styles.option}>
              <input
                type={type === "single" ? "radio" : "checkbox"}
                name="correct"
                aria-label={`الخيار ${formatNumber(i + 1)} صحيح`}
                checked={o.correct}
                onChange={(e) => setOption(i, { correct: e.target.checked })}
              />
              <Input
                aria-label={`الخيار ${formatNumber(i + 1)}`}
                value={o.text}
                onChange={(e) => setOption(i, { text: e.target.value })}
              />
            </div>
          ))}
          {options.length < 6 ? (
            <Button onClick={() => setOptions((all) => [...all, { text: "", correct: false }])}>خيارٌ آخر</Button>
          ) : null}
        </fieldset>
      )}

      <Field
        id="qAnswer"
        label="الجواب للمحكّم"
        required={usage !== "remote"}
        hint="يراه المحكّم في الشفهي، ولا يراه المشارك."
      >
        <Textarea id="qAnswer" name="answer" rows={2} required={usage !== "remote"} defaultValue={question?.answer} />
      </Field>

      <FormActions>
        <Button type="submit" variant="primary" pending={pending}>
          {question ? "احفظ السؤال" : "أضِف السؤال"}
        </Button>
      </FormActions>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
    </form>
  );
}

/**
 * «يتبع سؤالاً» (`adr/0069`): بحثٌ في نصّ الأصول الممكنة — أسئلةٌ لا تتبع غيرها.
 * والتابع لا يُسحب إلا مع أصله وبعده مباشرة، وتفرض القاعدة الاستعمال والمسار.
 */
function ParentPicker({
  programId,
  exceptId,
  value,
  onChange,
}: {
  programId: string;
  exceptId: string | null;
  value: { id: string; text: string } | null;
  onChange: (next: { id: string; text: string } | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<ParentOption[] | null>(null);
  const [searching, start] = useTransition();

  // النتائج تُعرض ما دام البحث حرفين فأكثر — فلا يُفرَّغ شيءٌ داخل الأثر.
  const active = !value && query.trim().length >= 2;
  useEffect(() => {
    if (!active) return;
    // ردٌّ قديم يصل بعد الأحدث لا يستبدله.
    let current = true;
    const timer = setTimeout(() => {
      start(async () => {
        const result = await searchParents(programId, query, exceptId);
        if (current) setFound(result);
      });
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [active, query, programId, exceptId]);

  return (
    <div className={styles.parent}>
      <Field
        id="qParent"
        label="يتبع سؤالاً"
        hint="اختياري — لسؤالٍ لا يُفهم إلا بعد أصله، فيأتي بعده مباشرة. ابحث بنصّ الأصل."
      >
        {value ? (
          <span className={styles.parentChosen}>
            <span>{value.text}</span>
            <Button onClick={() => onChange(null)} aria-label="إلغاء ربطه بأصله">
              إلغاء الربط
            </Button>
          </span>
        ) : (
          <Input
            id="qParent"
            type="search"
            value={query}
            placeholder="ابحث في نصّ الأسئلة"
            autoComplete="off"
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
      </Field>
      {active && found ? (
        found.length === 0 ? (
          <Muted>{searching ? "يبحث…" : "لا أصل يطابق — والتابع لا يكون أصلاً لغيره."}</Muted>
        ) : (
          <ul className={styles.parentList} aria-label="الأصول الممكنة">
            {found.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  className={styles.parentOption}
                  onClick={() => {
                    onChange({ id: o.id, text: o.text });
                    setQuery("");
                  }}
                >
                  {o.text}
                  <span className={styles.difficultyHint}> · {USAGE[o.usage]}</span>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}

// ══ ٥ · نتائج الاختبار عن بعد ══

function ResultsStep({ tracks, results }: { tracks: Track[]; results: ResultRow[] }) {
  const passed = results.filter((r) => r.passed).length;
  const columns: Column<ResultRow>[] = [
    { key: "name", header: "المشارك", primary: true, render: (r) => r.name },
    { key: "no", header: "رقم التسجيل", align: "end", render: (r) => (r.registrationNo === null ? "—" : formatNumber(r.registrationNo)) },
    { key: "track", header: "المسار", render: (r) => tracks.find((t) => t.id === r.trackId)?.name ?? "—" },
    { key: "exam", header: "الاختبار", render: (r) => r.examName },
    { key: "attempts", header: "المحاولات", align: "end", render: (r) => `${formatNumber(r.attempts)}${r.open ? " (جارية)" : ""}` },
    { key: "best", header: "الأعلى", align: "end", render: (r) => (r.bestPercent === null ? "—" : pct(r.bestPercent)) },
    { key: "texts", header: "فتح النص", align: "end", render: (r) => formatNumber(r.textsOpened) },
    { key: "passed", header: "النتيجة", render: (r) => (r.passed ? "اجتاز" : r.bestPercent === null ? "لم يسلّم" : "لم يجتز") },
  ];
  return (
    <Step
      n={5}
      title="نتائج الاختبار عن بعد"
      why="من دخل، وكم حاول، وأعلى ما بلغ — والمعتدّ أعلى محاولاته."
      done={passed > 0}
      state={<span>{results.length === 0 ? "لم يدخل أحد بعد." : `${formatNumber(results.length)} دخلوا · ${formatNumber(passed)} اجتازوا`}</span>}
    >
      <DataTable
        columns={columns}
        rows={results}
        rowKey={(r) => r.key}
        total={results.length}
        page={1}
        pageSize={Math.max(results.length, 1)}
        empty={{ title: "لا محاولات", body: "تظهر هنا محاولات المشاركين حين تُفتح النافذة." }}
      />
    </Step>
  );
}
