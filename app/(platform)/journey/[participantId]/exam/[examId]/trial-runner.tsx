"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/shared/form";
import { CriteriaGuide, CriteriaList } from "@/components/shared/criteria-guide";
import { AnswerBox, HadithAnswer, QuestionBox } from "@/components/shared/hadith-answer";
import { Modal } from "@/components/shared/modal";
import { formatDateBoth, formatNumber } from "@/lib/format";
import { bumpMark, countMarks } from "@/lib/exams/opening";
import type { TrialQuestion, TrialResult, TrialState } from "@/lib/exams/trial";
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

/**
 * الاختبار التجريبي (`adr/0073`، `adr/0076`): البيان للمشارك، ثم يقرأ هو والمختبِر معايير التحكيم ويسلّمه جواله،
 * فيقرأ المختبِر كل سؤال وأمامه الجواب ورأس كل حديث، ويعلّم الأخطاء بأسمائها، ثم يُنهي ويعيد الجوال فيرى المشارك نتيجته بلا درجة.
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
}) {
  const router = useRouter();
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [state, setState] = useState<TrialState | null>(null);
  const [handedOver, setHandedOver] = useState(false);
  const [readCriteria, setReadCriteria] = useState(false);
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
          setHandedOver(false);
          setReadCriteria(false);
          router.refresh();
        }}
      />
    );
  }

  if (state?.status === "open" && attemptId) {
    if (!handedOver) {
      return (
        <section className={styles.intro}>
          <h1>قبل أن تبدأ</h1>
          <p className={styles.muted}>
            المحاولة {formatNumber(state.attemptNo)} من {formatNumber(state.maxAttempts)}، فيها {formatNumber(state.questions.length)}{" "}
            سؤالاً. اقرآها معاً، كلٌّ قسمه، ثم المعايير.
          </p>

          <section className={`${styles.role} ${styles.roleParticipant}`} aria-labelledby="for-participant">
            <h2 id="for-participant" className={styles.roleHead}>
              <span className={styles.roleTag}>للمشارك</span> أنت صاحب الجوال
            </h2>
            <ul className={styles.rules}>
              <li>سلّم جوالك للمختبِر، ولا تنظر إلى الشاشة حتى ينتهي.</li>
              <li>أجب من حفظك بصوتك، سؤالاً بعد سؤال.</li>
              <li>إن عجزت عن بدء حديث قرأ عليك رأسه، وتكمل أنت.</li>
              <li>بعد آخر سؤال يعيد إليك جوالك، فترى نتيجتك: ما أخطأت فيه ونوعه.</li>
            </ul>
          </section>

          <section className={`${styles.role} ${styles.roleTester}`} aria-labelledby="for-tester">
            <h2 id="for-tester" className={styles.roleHead}>
              <span className={styles.roleTag}>للمختبِر</span> أنت من يمسك الجوال
            </h2>
            <ul className={styles.rules}>
              <li>اقرأ عليه السؤال من مربع «اقرأ هذا على المشارك» كما هو.</li>
              <li>لا تقرأ عليه مربع «الجواب الصحيح»؛ قارن به جوابه.</li>
              <li>علّم كل خطأ بعدد مراته من معايير التحكيم، أو «بلا خطأ».</li>
              <li>إن عجز عن بدء حديث اقرأ عليه رأسه المظلَّل، ثم دعه يكمل.</li>
              <li>بعد آخر سؤال اضغط «أنهِ الاختبار»، وأعد الجوال لصاحبه.</li>
            </ul>
          </section>

          <h2 className={styles.sub}>معايير التحكيم — لكما معاً</h2>
          <CriteriaList criteria={state.criteria} />
          <label className={styles.ack}>
            <input type="checkbox" checked={readCriteria} onChange={(e) => setReadCriteria(e.target.checked)} />
            قرأناها أنا والمختبِر
          </label>
          <div className={styles.steps}>
            <Button
              onClick={() => {
                setState(null);
                setAttemptId(null);
                setReadCriteria(false);
                router.refresh();
              }}
            >
              رجوع
            </Button>
            <Button variant="primary" disabled={!readCriteria} onClick={() => setHandedOver(true)}>
              أنا المختبِر، ابدأ
            </Button>
          </div>
        </section>
      );
    }
    return <TesterSheet key={attemptId} attemptId={attemptId} initial={state} onDone={setState} />;
  }

  const used = maxAttempts !== null && attempts >= maxAttempts;
  const last = lastExamMoment(closesAt);
  return (
    <section className={styles.intro}>
      <h1>{name}: جرّب الاختبار النهائي قبل موعده</h1>
      <h2 className={styles.sub}>لماذا؟</h2>
      <p>
        الاختبار النهائي شفهيٌّ أمام لجنة: يقرأ عليك المحكّم السؤال، فتجيب من حفظك، ويرصد أخطاءك. والاختبار التجريبي يضعك في الموقف نفسه قبل
        موعده، بالأسئلة نفسها وطريقتها، فتعرف:
      </p>
      <ul className={styles.rules}>
        <li>شكل الأسئلة وأنماطها، فلا تفاجئك يوم الاختبار.</li>
        <li>مواضع ضعفك، فتراجعها قبل الموعد.</li>
      </ul>
      <p>وهو لا يُحتسب في درجتك، ولا يؤثر في تأهلك، ولا يراه المحكّمون.</p>
      <h2 className={styles.sub}>كيف تطبّقه؟</h2>
      <ol className={styles.rules}>
        <li>اختر مختبِراً: أحد أهلك أو زملائك ممن يحسن القراءة. لا يحتاج حساباً في المنصة.</li>
        <li>اجلسا في مكانٍ هادئ، واضغط «ابدأ المحاولة»، ثم سلّمه جوالك.</li>
        <li>يقرأ عليك المختبِر كل سؤال، وأمامه نص الحديث الصحيح.</li>
        <li>أجب من حفظك بصوتك، ولا تنظر إلى الشاشة.</li>
        <li>يعلّم المختبِر ما أخطأت فيه، أو «بلا خطأ»، ثم ينتقل للسؤال التالي.</li>
        <li>
          إن عجزت عن بدء حديث قرأ عليك المختبِر رأسه (كلمة أو كلمتين من متنه)، وتكمل أنت. وما يقع منك يعلّمه بمعايير التحكيم، وتقرآنها معاً قبل
          البدء، كما في الاختبار النهائي.
        </li>
        <li>بعد آخر سؤال يضغط المختبِر «أنهِ الاختبار» ويعيد إليك جوالك، فترى نتيجتك: الأسئلة التي أخطأت فيها ونوع الخطأ.</li>
      </ol>
      <p>
        لك <b>{maxAttempts ? attemptsText(maxAttempts) : "محاولات"}</b>
        {last ? (
          <>
            {" "}
            حتى <b>{formatDateBoth(last, { weekday: true })}</b>
          </>
        ) : null}
        ، وتتغيّر الأسئلة في كل محاولة، وكلها مما حفظته. وعددها عدد أسئلة نهائي مسارك ({formatNumber(questionCount)})، فإن لم تبلغ أحاديثُك
        ذلك فبقدر ما حفظته، وأقلّها ثلاثة. والمحاولة تُحسب من لحظة بدئها، فابدأها والمختبِر عندك.
      </p>
      <p>
        <b>وصيةٌ أخيرة:</b> التجريبي لك وحدك، وصدقك فيه هو الذي يكشف لك ما تراجع.
      </p>
      {maxAttempts !== null && attempts > 0 ? (
        <p className={styles.muted}>
          استعملت {formatNumber(attempts)} من {attemptsText(maxAttempts)}.
        </p>
      ) : null}

      {openAttemptId ? (
        <Button variant="primary" pending={pending} onClick={begin}>
          أكمل محاولتك
        </Button>
      ) : blockers.length > 0 ? (
        <ul className={styles.blockers}>
          {blockers.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      ) : (
        <Button variant="primary" pending={pending} onClick={begin} disabled={used}>
          ابدأ المحاولة
        </Button>
      )}
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
    </section>
  );
}

/**
 * ورقة المختبِر (`adr/0076`): سؤالٌ في الشاشة بمربعه، والجواب في مربعه ورأس كل حديثٍ مظلَّل، والمعايير بأسمائها بلا قيمها
 * بمقاسٍ واحد، و«معايير التحكيم» يرجع إليها. والتعليم يُعدَّل حتى الإنهاء.
 */
function TesterSheet({ attemptId, initial, onDone }: { attemptId: string; initial: Open; onDone: (s: TrialState) => void }) {
  const [questions, setQuestions] = useState<TrialQuestion[]>(initial.questions);
  const [index, setIndex] = useState(Math.min(initial.index, initial.questions.length) - 1);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const q = questions[index]!;
  const total = questions.length;
  const unmarked = questions.filter((x) => !x.marked).length;
  const counts = countMarks(q.marks);
  const criteria = [...initial.criteria, ...q.criteria];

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

  function go(to: number) {
    setIndex(to);
    void visitTrialQuestion(attemptId, to + 1);
  }

  function finish() {
    start(async () => {
      const r = await finishTrial(attemptId);
      setConfirming(false);
      if (r.error) setError(r.error);
      else if (r.state) onDone(r.state);
    });
  }

  return (
    <section className={styles.question}>
      <details className={styles.testerGuide}>
        <summary>أنت المختبِر، شكراً لك</summary>
        <ul className={styles.rules}>
          <li>اقرأ السؤال على المشارك كما هو، ولا تقرأ عليه نص الحديث.</li>
          <li>قارن جوابه بالنص الظاهر لك، وعلّم كل خطأ وقع فيه بعدد مراته، أو «بلا خطأ».</li>
          <li>إن عجز عن بدء حديث: اقرأ عليه رأسه المظلَّل، ثم دعه يكمل، وعلّم ما وقع بمعايير التحكيم.</li>
          <li>بعد آخر سؤال اضغط «أنهِ الاختبار»، وأعد الجوال لصاحبه.</li>
        </ul>
      </details>

      <p className={styles.where}>
        السؤال {formatNumber(index + 1)} من {formatNumber(total)}
        {unmarked > 0 ? ` · لم يُعلَّم ${formatNumber(unmarked)}` : " · عُلّمت كلها"}
      </p>
      <CriteriaGuide criteria={criteria} />

      <h1 className={styles.srOnly}>السؤال {formatNumber(index + 1)}</h1>
      <QuestionBox text={q.text} pattern={q.pattern} />
      <AnswerBox answer={q.answer} openingWords={q.openingWords} />

      <p className={styles.sub}>أخطاء هذا السؤال</p>
      <div className={styles.marks} role="group" aria-label="أخطاء هذا السؤال">
        {criteria.map((c) => {
          const n = counts.get(c.id) ?? 0;
          return (
            <span key={c.id} className={styles.markPair}>
              <button
                type="button"
                aria-pressed={n > 0}
                className={`${styles.mark} ${n > 0 ? styles.markOn : ""}`}
                disabled={n >= 20}
                title={c.description ?? undefined}
                onClick={() =>
                  save({
                    ...q,
                    marked: true,
                    marks: bumpMark(q.marks, c.id, 1),
                  })
                }
              >
                <span className={styles.markName}>{c.label}</span>
                <span className={styles.markCount}>{n > 0 ? `×${formatNumber(n)}` : "\u00a0"}</span>
              </button>
              <button
                type="button"
                className={styles.markLess}
                disabled={n === 0}
                aria-label={`أنقص «${c.label}» مرة`}
                onClick={() =>
                  save({
                    ...q,
                    marked: true,
                    marks: bumpMark(q.marks, c.id, -1),
                  })
                }
              >
                −
              </button>
            </span>
          );
        })}
        <button
          type="button"
          aria-pressed={q.marked && q.marks.length === 0}
          className={`${styles.mark} ${styles.markClean}`}
          onClick={() => save({ ...q, marked: true, marks: [] })}
        >
          بلا خطأ
        </button>
      </div>
      {criteria.length === 0 ? <p className={styles.warn}>لم تُضف معايير الخطأ بعد — علّم «بلا خطأ» أو أنهِ الاختبار.</p> : null}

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
      {index < total - 1 ? <Button onClick={() => setConfirming(true)}>أنهِ الاختبار</Button> : null}

      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}

      <Modal open={confirming} title="إنهاء الاختبار" onClose={() => setConfirming(false)}>
        <p>
          {unmarked > 0
            ? `بقي ${formatNumber(unmarked)} من ${formatNumber(total)} لم يُعلَّم، ويظهر في النتيجة «لم يُعلَّم». `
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

/** النتيجة للمشارك: بلا درجة — السليم، وما لم يُعلَّم، والأخطاء بأنواعها، والأسئلة التي فيها خطأ بنص حديثها. */
function TrialResultView({ name, result, left, onBack }: { name: string; result: TrialResult; left: number; onBack: () => void }) {
  return (
    <section className={styles.result}>
      <h1>{name}: نتيجتك</h1>
      <p className={styles.big}>
        {formatNumber(result.clean)} من {formatNumber(result.total)}
      </p>
      <p>
        سؤالاً بلا خطأ.
        {result.unmarked > 0 ? ` ولم يُعلَّم ${formatNumber(result.unmarked)}.` : ""}
      </p>
      {result.errors.length > 0 ? (
        <>
          <h2 className={styles.sub}>أخطاؤك بأنواعها</h2>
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
          <h2 className={styles.sub}>راجع هذه الأحاديث</h2>
          <ol className={styles.mistakes}>
            {result.mistakes.map((m, i) => (
              <li key={i}>
                <p className={styles.qText}>{m.text}</p>
                <p className={styles.muted}>
                  {[
                    ...m.errors.map((e) => (e.count > 1 ? `${e.label} ×${formatNumber(e.count)}` : e.label)),
                    ...(m.opened > 0 ? [m.opened > 1 ? `فُتح عليك ×${formatNumber(m.opened)}` : "فُتح عليك"] : []),
                  ].join(" · ")}
                </p>
                <HadithAnswer answer={m.answer} openingWords={null} />
              </li>
            ))}
          </ol>
        </>
      ) : null}
      <p className={styles.muted}>{left > 0 ? `بقي لك ${attemptsText(left)}، والأسئلة تتغيّر في كل محاولة.` : "استعملت محاولاتك كلها."}</p>
      <Button variant="primary" onClick={onBack}>
        عُد إلى صفحة الاختبار
      </Button>
    </section>
  );
}
