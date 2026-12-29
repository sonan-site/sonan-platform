"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/shared/form";
import { HadithAnswer, keyedCount } from "@/components/shared/hadith-answer";
import { CountButton, CriteriaGuide } from "@/components/shared/marking";
import { Modal } from "@/components/shared/modal";
import { ScopeNote } from "@/components/shared/scope-note";
import { formatDateBoth, formatNumber, formatPercent } from "@/lib/format";
import { bumpMark, countMarks, openedFromCount } from "@/lib/exams/opening";
import type { TrialQuestion, TrialResult, TrialState } from "@/lib/exams/trial";
import { TRIAL_SCOPE_NOTE } from "@/lib/exams/scope-note";
import { lastExamMoment } from "@/lib/participants/exam-card";
import { finishTrial, markTrialQuestion, startTrial, visitTrialQuestion } from "./trial-actions";
import styles from "./exam.module.css";

type Open = Extract<TrialState, { status: "open" }>;

/** «محاولتان» لا «2 محاولات». */
function attemptsText(n: number): string {
  if (n === 1) return "محاولةٌ واحدة";
  if (n === 2) return "محاولتان";
  if (n <= 10) return `${formatNumber(n)} محاولات`;
  return `${formatNumber(n)} محاولة`;
}

type Criterion = { id: string; label: string; description: string | null };

/**
 * الاختبار التجريبي (`adr/0073` · `adr/0076`): صفحةٌ للمشارك (لماذا، واختر مختبِرك)، ثم يسلّم جواله فصفحةٌ
 * للمختبِر (كيف يختبره، ومعايير التحكيم) وفيها «رجوع» و«ابدأ المحاولة» — والمحاولة لا تُحسب إلا منها. ثم يقرأ
 * المختبِر كل سؤال ويعلّم، ويُنهي ويعيد الجوال فيرى المشارك درجته بحسب تقييم مختبِره.
 */
export function TrialRunner({
  examId,
  name,
  questionCount,
  maxAttempts,
  attempts,
  closesAt,
  openAttemptId,
  blockers,
  criteria,
}: {
  examId: string;
  name: string;
  /** عدد أسئلة نهائي المسار — أقصى الورقة، وتقصر بقدر ما بلغه (adr/0074). */
  questionCount: number;
  maxAttempts: number | null;
  attempts: number;
  closesAt: string | null;
  openAttemptId: string | null;
  blockers: string[];
  /** معايير التحكيم بأسمائها وأوصافها بلا قيمها، لصفحة المختبِر (adr/0076). */
  criteria: Criterion[];
}) {
  const router = useRouter();
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [state, setState] = useState<TrialState | null>(null);
  const [page, setPage] = useState<"participant" | "tester">("participant");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function begin() {
    start(async () => {
      const r = await startTrial(examId);
      setError(r.error ?? null);
      if (r.attemptId) setAttemptId(r.attemptId);
      if (r.state) setState(r.state);
    });
  }

  if (state?.status === "submitted") {
    return (
      <TrialResultView
        name={state.exam}
        result={state.result}
        left={Math.max(0, state.maxAttempts - state.attemptNo)}
        onBack={() => {
          setState(null);
          setAttemptId(null);
          setPage("participant");
          router.refresh();
        }}
      />
    );
  }

  if (state?.status === "open" && attemptId) {
    return <TesterSheet key={attemptId} attemptId={attemptId} initial={state} onDone={setState} />;
  }

  const used = maxAttempts !== null && attempts >= maxAttempts;
  const last = lastExamMoment(closesAt);
  const errorLine = error ? (
    <p role="alert" className={styles.error}>
      {error}
    </p>
  ) : null;

  if (page === "tester") {
    return (
      <section className={styles.intro}>
        <h1>أنت المختبِر: اقرأ قبل أن تبدأ</h1>
        <p>تقوم في هذا الاختبار مقام المحكّم في الاختبار النهائي، فاحكم كما يحكم: بدقة، ولا تترك خطأً يمر.</p>
        <h2 className={styles.sub}>كيف تختبره؟</h2>
        <ol className={styles.rules}>
          <li>اقرأ السؤال على المشارك كما هو، ولا تقرأ عليه الجواب.</li>
          <li>قارن جوابه بالجواب الظاهر لك.</li>
          <li>إن أخطأ: قل له «خطأ» ليصحّح بنفسه، فإن عجز فاقرأ له الصواب.</li>
          <li>إن عجز عن بدء حديث: اقرأ عليه رأسه المظلَّل، واضغط «مفتاح البداية».</li>
          <li>علّم ما وقع منه بعدد مراته، أو «بلا خطأ»، ثم انتقل للسؤال التالي.</li>
          <li>بعد آخر سؤال اضغط «أنهِ الاختبار»، وأعد الجوال لصاحبه.</li>
        </ol>
        {criteria.length > 0 ? (
          <>
            <h2 className={styles.sub}>معايير التقييم</h2>
            <p className={styles.muted}>وتفاصيلها في زر «معايير التحكيم» أثناء الاختبار.</p>
            <dl className={styles.criteriaList}>
              {criteria.map((c) => (
                <div key={c.id}>
                  <dt>{c.label}</dt>
                  {c.description ? <dd>{c.description}</dd> : null}
                </div>
              ))}
            </dl>
          </>
        ) : null}
        <p>{openAttemptId ? "المحاولة بدأت من قبل، فتكمل من حيث وقفت." : "المحاولة تُحسب من لحظة الضغط على «ابدأ المحاولة»."}</p>
        <div className={styles.steps}>
          <Button onClick={() => setPage("participant")}>رجوع</Button>
          <Button variant="primary" pending={pending} onClick={begin} disabled={!openAttemptId && used}>
            {openAttemptId ? "أكمل المحاولة" : "ابدأ المحاولة"}
          </Button>
        </div>
        {errorLine}
      </section>
    );
  }

  return (
    <section className={styles.intro}>
      <h1>{name}: جرّب الاختبار النهائي قبل موعده</h1>
      <ScopeNote text={TRIAL_SCOPE_NOTE} />
      <h2 className={styles.sub}>لماذا؟</h2>
      <p>
        الاختبار النهائي شفهي أمام محكّم: يقرأ عليك السؤال، فتجيب من حفظك، ويرصد أخطاءك. والتجريبي يضعك في الموقف نفسه
        قبل موعده، فتعرف:
      </p>
      <ul className={styles.rules}>
        <li>شكل الأسئلة وأنماطها، فلا تفاجئك يوم الاختبار.</li>
        <li>مواضع ضعفك، فتراجعها قبل الموعد.</li>
      </ul>
      <p>ولا يُحتسب في درجتك، ولا يؤثر في تأهلك، ولا يراه المحكّمون.</p>
      <h2 className={styles.sub}>اختر مختبِرك</h2>
      <p>
        من أهلك أو زملائك، ممن يحسن قراءة الحديث ويدقق فيها، ولا يحتاج حساباً في المنصة. المحكّم في النهائي حافظ ودقيق
        ولا يترك خطأً يمر، فإن تساهل معك مختبِرك فلا تظن أن المحكّم سيتساهل. وكلما كان مختبِرك أدق، صدقت نتيجتك.
      </p>
      <h2 className={styles.sub}>أثناء الاختبار</h2>
      <p>
        أجب من حفظك بصوتك، ولا تنظر إلى الشاشة. وبعد آخر سؤال يعيد إليك جوالك، فترى درجتك بحسب تقييمه، وأخطاءك
        بأنواعها.
      </p>
      <p>
        لك <b>{maxAttempts ? attemptsText(maxAttempts) : "محاولات"}</b>
        {last ? (
          <>
            {" "}
            حتى <b>{formatDateBoth(last)}</b>
          </>
        ) : null}
        ، وتتغيّر الأسئلة في كل محاولة، وكلها مما حفظته. وعددها عدد أسئلة نهائي مسارك ({formatNumber(questionCount)})، فإن لم
        تبلغ أحاديثك ذلك فبقدر ما حفظته، وأقلها ثلاثة.
      </p>
      <p>
        <b>وصية أخيرة:</b> التجريبي لك وحدك، وصدقك فيه هو الذي يكشف لك ما تراجع.
      </p>
      {maxAttempts !== null && attempts > 0 ? (
        <p className={styles.muted}>
          استعملت {formatNumber(attempts)} من {attemptsText(maxAttempts)}.
        </p>
      ) : null}

      {!openAttemptId && blockers.length > 0 ? (
        <ul className={styles.blockers}>
          {blockers.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      ) : (
        <Button variant="primary" onClick={() => setPage("tester")} disabled={!openAttemptId && used}>
          سلّم الجوال لمختبِرك
        </Button>
      )}
      {errorLine}
    </section>
  );
}

/** ورقة المختبِر: سؤالٌ في الشاشة، ونصه ومفاتيحه، والمعايير بأسمائها بلا قيمها، والتعليم يُعدَّل حتى الإنهاء. */
function TesterSheet({ attemptId, initial, onDone }: { attemptId: string; initial: Open; onDone: (s: TrialState) => void }) {
  const [questions, setQuestions] = useState<TrialQuestion[]>(initial.questions);
  const [index, setIndex] = useState(Math.min(initial.index, initial.questions.length) - 1);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const q = questions[index]!;
  const total = questions.length;
  const unmarked = questions.filter((x) => !x.marked).length;
  /** ما لم يُعلَّم سوى الحاضر، فالحاضر يُحسب «بلا خطأ» عند الإنهاء. */
  const unreached = unmarked - (q.marked ? 0 : 1);
  const counts = countMarks(q.marks);
  const criteria = [...initial.criteria, ...q.criteria];
  const keyed = keyedCount(q.answer, q.openingWords);

  function save(next: TrialQuestion) {
    const before = q;
    setQuestions((all) => all.map((x) => (x.id === next.id ? next : x)));
    start(async () => {
      const r = await markTrialQuestion(attemptId, next.id, next.marked ? next.marks : null, next.marked ? next.opened : []);
      if (r.error) {
        setError(r.error);
        setQuestions((all) => all.map((x) => (x.id === before.id ? before : x)));
        if (r.late) finish();
      } else setError(null);
    });
  }

  /** السؤال الذي وصله المختبِر وتجاوزه بلا تعليم «بلا خطأ» (adr/0076)؛ وما لم يصله يبقى «لم يُعلَّم». */
  function go(to: number) {
    if (to !== index && !q.marked) save({ ...q, marked: true, marks: [], opened: [] });
    setIndex(to);
    void visitTrialQuestion(attemptId, to + 1);
  }

  function finish() {
    const current = q;
    start(async () => {
      if (!current.marked) {
        const m = await markTrialQuestion(attemptId, current.id, [], []);
        if (m.error && !m.late) {
          setConfirming(false);
          setError(m.error);
          return;
        }
      }
      const r = await finishTrial(attemptId);
      setConfirming(false);
      if (r.error) setError(r.error);
      else if (r.state) onDone(r.state);
    });
  }

  return (
    <section className={styles.question}>
      <div className={styles.qBar}>
        <p className={styles.where}>
          السؤال {formatNumber(index + 1)} من {formatNumber(total)}
          {q.pattern ? ` · ${q.pattern}` : ""}
        </p>
        <CriteriaGuide criteria={criteria} />
      </div>

      <section className={styles.askBox} aria-label="السؤال">
        <p className={styles.boxTitle}>اقرأه على المشارك</p>
        <h1 className={styles.qText}>{q.text}</h1>
      </section>

      <HadithAnswer answer={q.answer} openingWords={q.openingWords} />

      <section className={styles.markBox} aria-label="تقييم هذا السؤال">
        <p className={styles.boxTitle}>
          التقييم
          {unmarked > 0 ? ` · لم يُعلَّم ${formatNumber(unmarked)}` : " · عُلّمت كلها"}
        </p>
        <div className={styles.marks} role="group" aria-label="أخطاء هذا السؤال">
          {criteria.map((c) => {
            const n = counts.get(c.id) ?? 0;
            return (
              <CountButton
                key={c.id}
                label={c.label}
                count={n}
                max={c.zeroes ? q.hadiths : 20}
                disabled={pending}
                onAdd={() => save({ ...q, marked: true, marks: bumpMark(q.marks, c.id, 1) })}
                onLess={() => save({ ...q, marked: true, marks: bumpMark(q.marks, c.id, -1) })}
              />
            );
          })}
          {keyed > 0 ? (
            <CountButton
              label="مفتاح البداية"
              count={q.opened.length}
              max={keyed}
              disabled={pending}
              onAdd={() => save({ ...q, marked: true, opened: openedFromCount(q.opened.length + 1, keyed) })}
              onLess={() => save({ ...q, marked: true, opened: openedFromCount(q.opened.length - 1, keyed) })}
            />
          ) : null}
          <button
            type="button"
            aria-pressed={q.marked && q.marks.length === 0 && q.opened.length === 0}
            className={`${styles.mark} ${styles.markClean}`}
            disabled={pending}
            onClick={() => save({ ...q, marked: true, marks: [], opened: [] })}
          >
            بلا خطأ
          </button>
        </div>
        {criteria.length === 0 ? <p className={styles.warn}>لم تُضف معايير الخطأ بعد — علّم «بلا خطأ» أو أنهِ الاختبار.</p> : null}
      </section>

      <div className={styles.steps} role="group" aria-label="التنقّل بين الأسئلة">
        <Button disabled={index === 0} onClick={() => go(index - 1)}>
          السابق
        </Button>
        {index < total - 1 ? (
          <Button variant="primary" onClick={() => go(index + 1)}>
            التالي
          </Button>
        ) : (
          <Button variant="primary" onClick={() => setConfirming(true)}>
            أنهِ الاختبار
          </Button>
        )}
      </div>
      {index < total - 1 ? (
        <Button onClick={() => setConfirming(true)}>أنهِ الاختبار</Button>
      ) : null}

      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}

      <Modal open={confirming} title="إنهاء الاختبار" onClose={() => setConfirming(false)}>
        <p>
          {unreached > 0
            ? `بقي ${formatNumber(unreached)} من ${formatNumber(total)} لم تصله، ويظهر في النتيجة «لم يُعلَّم». وهذا السؤال إن لم تعلّمه يُحسب «بلا خطأ». `
            : "عُلّمت الأسئلة كلها. "}
          بعد الإنهاء لا يُعدَّل التعليم، فأعد الجوال لصاحبه ليرى نتيجته.
        </p>
        <Button variant="primary" pending={pending} onClick={finish}>
          أنهِ الاختبار
        </Button>
      </Modal>
    </section>
  );
}

/** النتيجة للمشارك (adr/0076): الدرجة والنسبة بحسب تقييم مختبِره، والسليم، وما لم يُعلَّم، والأخطاء بأنواعها، والأسئلة التي فيها خطأ بنص حديثها. */
function TrialResultView({ name, result, left, onBack }: { name: string; result: TrialResult; left: number; onBack: () => void }) {
  return (
    <section className={styles.result}>
      <h1>{name}: نتيجتك</h1>
      {result.percent !== null ? (
        <>
          <p className={styles.big}>نتيجتك بحسب تقييم مختبِرك: {formatPercent(result.percent / 100)}</p>
          <p>
            {formatNumber(result.score)} من {formatNumber(result.maxScore)} · {formatNumber(result.clean)} سؤالاً بلا خطأ
          </p>
          <p className={styles.muted}>
            هذه الدرجة من تقييم من اختبرك، والمحكّم في الاختبار النهائي حافظ ودقيق، فخذها تقديراً لا حكماً.
          </p>
        </>
      ) : (
        <p>لم يُعلَّم سؤال، فلا درجة لهذه المحاولة.</p>
      )}
      {result.unmarked > 0 ? <p className={styles.muted}>لم يُعلَّم: {formatNumber(result.unmarked)}</p> : null}
      {result.errors.length > 0 ? (
        <>
          <h2 className={styles.sub}>أخطاؤك</h2>
          <ul className={styles.rules}>
            {result.errors.map((e) => (
              <li key={e.label}>
                {e.label}: {formatNumber(e.count)}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {result.mistakes.length > 0 ? (
        <>
          <h2 className={styles.sub}>الأسئلة التي أخطأت فيها</h2>
          <ol className={styles.mistakes}>
            {result.mistakes.map((m, i) => (
              <li key={i}>
                <p className={styles.qText}>{m.text}</p>
                <p className={styles.muted}>
                  {[...m.errors.map((e) => (e.count > 1 ? `${e.label} ×${formatNumber(e.count)}` : e.label)),
                    ...(m.opened > 0 ? [m.opened > 1 ? `مفتاح البداية ×${formatNumber(m.opened)}` : "مفتاح البداية"] : [])].join(" · ")}
                </p>
                <HadithAnswer answer={m.answer} openingWords={null} title="النص الصحيح" />
              </li>
            ))}
          </ol>
        </>
      ) : null}
      {result.review.length > 0 ? (
        <>
          <h2 className={styles.sub}>أحاديث تحتاج مراجعة</h2>
          <p className={styles.muted}>
            قال مختبِرك إن فيها ما لم تحفظه، فخُصم نصيبه من درجة السؤال، كما يُخصم في النهائي. راجعها قبل موعده.
          </p>
          <ol className={styles.mistakes}>
            {result.review.map((m, i) => (
              <li key={i}>
                <p className={styles.qText}>{m.text}</p>
                <HadithAnswer answer={m.answer} openingWords={null} title="النص الصحيح" />
              </li>
            ))}
          </ol>
        </>
      ) : null}
      <p className={styles.muted}>
        {left > 0 ? `بقي لك ${attemptsText(left)}، والأسئلة تتغيّر في كل محاولة.` : "استعملت محاولاتك كلها."}
      </p>
      <Button variant="primary" onClick={onBack}>
        عُد إلى صفحة الاختبار
      </Button>
    </section>
  );
}
