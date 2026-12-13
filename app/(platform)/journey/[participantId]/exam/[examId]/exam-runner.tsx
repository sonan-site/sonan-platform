"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/shared/form";
import { Modal } from "@/components/shared/modal";
import { clockText, durationText, type AttemptQuestion, type AttemptState } from "@/lib/exams/attempt";
import { formatNumber, now } from "@/lib/format";
import { splitVerses } from "@/lib/programs/material";
import { answerQuestion, attemptState, questionText, startAttempt, submitAttempt, visitQuestion } from "./actions";
import styles from "./exam.module.css";

const pct = (n: number) => `${formatNumber(n)}٪`;

type Result = { state?: AttemptState; attemptId?: string; error?: string };
type Open = Extract<AttemptState, { status: "open" }>;

/** «محاولتان» لا «2 محاولات» — العدد بصيغته العربية. */
function attemptsText(n: number): string {
  if (n === 1) return "محاولةٌ واحدة";
  if (n === 2) return "محاولتان";
  if (n <= 10) return `${formatNumber(n)} محاولات`;
  return `${formatNumber(n)} محاولة`;
}

/** «سؤالٌ واحد» · «سؤالان» · «٣ أسئلة» · «١٢ سؤالاً». */
function questionsText(n: number): string {
  if (n === 1) return "سؤالٌ واحد";
  if (n === 2) return "سؤالان";
  if (n <= 10) return `${formatNumber(n)} أسئلة`;
  return `${formatNumber(n)} سؤالاً`;
}

/** نص الحديث بخطّه، والآية بخط المصحف (س-٢٠ · س-٢١). */
function UnitText({ text }: { text: string }) {
  return (
    <>
      {splitVerses(text).map((part, i) =>
        part.verse ? (
          <span key={i} className={styles.verse}>
            {part.text}
          </span>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

/**
 * الاختبار عن بعد (`adr/0070`): الورقة كلها بين يدي المشارك، يتنقّل فيها ويغيّر
 * جوابه ثم يسلّم، ووقتٌ واحد **يعرضه** العدّاد ويحكم به الخادم. وانقضاؤه يسأل
 * الخادم فيُختم الاختبار هناك بما فيه.
 */
export function ExamRunner({
  examId,
  name,
  questionCount,
  secondsPerQuestion,
  maxAttempts,
  attempts,
  passPercentage,
  bestPercent,
  passed,
  openAttemptId,
  blockers,
}: {
  examId: string;
  name: string;
  questionCount: number;
  secondsPerQuestion: number | null;
  maxAttempts: number | null;
  attempts: number;
  passPercentage: number;
  bestPercent: number | null;
  passed: boolean;
  openAttemptId: string | null;
  blockers: string[];
}) {
  const router = useRouter();
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [state, setState] = useState<AttemptState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const apply = useCallback((result: Result) => {
    setError(result.error ?? null);
    if (result.attemptId) setAttemptId(result.attemptId);
    if (result.state) setState(result.state);
  }, []);

  function begin() {
    start(async () => apply(await startAttempt(examId)));
  }

  if (state?.status === "open" && attemptId) {
    return <PaperScreen key={attemptId} attemptId={attemptId} initial={state} onState={apply} />;
  }

  if (state?.status === "submitted") {
    return (
      <section className={styles.result}>
        <h1>{state.exam}</h1>
        {state.late ? (
          <p role="status" className={styles.warn}>
            انتهى وقت الاختبار فسُلِّم بما فيه.
          </p>
        ) : null}
        <p className={styles.big}>{pct(state.percent)}</p>
        <p>
          {formatNumber(state.score)} من {formatNumber(state.max)} —{" "}
          {state.passed ? (
            <b className={styles.ok}>اجتزت الاختبار. بارك الله فيك.</b>
          ) : (
            <b className={styles.warn}>دون نسبة الاجتياز ({pct(state.passPercentage)}).</b>
          )}
        </p>
        <Button
          variant="primary"
          onClick={() => {
            setState(null);
            setAttemptId(null);
            router.refresh();
          }}
        >
          عُد إلى صفحة الاختبار
        </Button>
      </section>
    );
  }

  const usedUp = maxAttempts !== null && attempts >= maxAttempts;
  const total = secondsPerQuestion ? questionCount * secondsPerQuestion : null;
  return (
    <section className={styles.intro}>
      <h1>{name}</h1>
      <ul className={styles.rules}>
        <li>{questionsText(questionCount)} من محفوظك.</li>
        {total ? (
          <li>
            وقت الاختبار كله {durationText(total, formatNumber)}، يبدأ حين تضغط «ابدأ» ولا يتوقف إن خرجت من الصفحة أو انقطع
            اتصالك.
          </li>
        ) : null}
        <li>تتنقّل بين الأسئلة وتغيّر جوابك ما دام الوقت باقياً، ثم تسلّم الاختبار.</li>
        {total ? <li>إذا انتهى الوقت سُلِّم اختبارك بما فيه، وما لم تُجب عنه يُحسب خطأً.</li> : null}
        <li>
          الاجتياز {pct(passPercentage)} فأكثر.
          {maxAttempts && maxAttempts > 1 ? ` لك ${attemptsText(maxAttempts)}، والمعتدّ أعلاها.` : null}
        </li>
        <li>إن انقطع اتصالك فعُد إلى هذه الصفحة: تجد أجوبتك ووقتك الباقي.</li>
      </ul>

      {bestPercent !== null ? (
        <p className={passed ? styles.ok : styles.warn}>
          أعلى نتيجة لك: {pct(bestPercent)} {passed ? "— اجتزت الاختبار." : ""}
          {!passed && maxAttempts ? ` (استعملت ${formatNumber(attempts)} من ${attemptsText(maxAttempts)})` : null}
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
        <Button variant="primary" pending={pending} onClick={begin}>
          {attempts > 0 && !usedUp ? "ابدأ محاولة جديدة" : "ابدأ الاختبار"}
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

const nowMs = () => now().getTime();

function PaperScreen({
  attemptId,
  initial,
  onState,
}: {
  attemptId: string;
  initial: Open;
  onState: (r: Result) => void;
}) {
  const [questions, setQuestions] = useState<AttemptQuestion[]>(initial.questions);
  const [answers, setAnswers] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(initial.questions.map((q) => [q.id, q.selected])),
  );
  const [at, setAt] = useState(() => Math.min(Math.max(initial.index - 1, 0), Math.max(initial.questions.length - 1, 0)));
  // المهلة بساعة الجهاز من ردّ الخادم — فتجمّد العدّاد في الخلفية لا يؤخّره.
  const [deadline, setDeadline] = useState<number | null>(() =>
    initial.secondsLeft === null ? null : nowMs() + initial.secondsLeft * 1000,
  );
  const [clock, setClock] = useState(nowMs);
  const [saving, setSaving] = useState(0);
  const [unsaved, setUnsaved] = useState<Record<string, string[]>>({});
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [texts, setTexts] = useState<Record<string, string | null>>({});
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  // الأجوبة تُرسل بترتيب النقر: الأخير يُكتب أخيراً.
  const chain = useRef<Promise<void>>(Promise.resolve());
  const visit = useRef<ReturnType<typeof setTimeout> | null>(null);
  const asked = useRef(false);
  const [retry, setRetry] = useState(0);

  const left = deadline === null ? null : Math.max(0, Math.ceil((deadline - clock) / 1000));
  const sync = useCallback((secondsLeft: number | null) => {
    setDeadline(secondsLeft === null ? null : nowMs() + secondsLeft * 1000);
  }, []);

  /** حالةٌ كاملة من الخادم: المسلَّمة تنهي الشاشة، والمفتوحة تُحدّث الورقة والوقت. */
  const reload = useCallback(
    (r: Result) => {
      if (r.error || !r.state) return setError(r.error ?? "تعذّرت قراءة الاختبار — أعد تحميل الصفحة.");
      if (r.state.status === "submitted") return onState(r);
      const s = r.state;
      if (s.questions.length > 0) {
        setQuestions(s.questions);
        setAnswers(Object.fromEntries(s.questions.map((q) => [q.id, q.selected])));
        setUnsaved({});
      }
      sync(s.secondsLeft);
      setError(null);
    },
    [onState, sync],
  );

  useEffect(() => {
    const timer = setInterval(() => setClock(nowMs()), 1000);
    return () => clearInterval(timer);
  }, []);

  // العودة إلى التبويب: بعد آخر جوابٍ مُرسل يُسأل الخادم عن الحال.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      setClock(nowMs());
      void chain.current.then(async () => reload(await attemptState(attemptId)));
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [attemptId, reload]);

  // انتهى الوقت: الخادم يختم الاختبار. وإن فشل الطلب أُعيد بعد مهلة — فلا تعلق على صفر.
  useEffect(() => {
    if (left !== 0 || asked.current) return;
    asked.current = true;
    const id = setTimeout(() => {
      void chain.current.then(async () => {
        const r = await attemptState(attemptId);
        if (r.state?.status === "submitted") return onState({ ...r, state: { ...r.state, late: true } });
        reload(r);
        asked.current = false;
        setRetry((n) => n + 1);
      });
    }, 2500);
    return () => clearTimeout(id);
  }, [left, attemptId, onState, reload, retry]);

  function save(questionId: string, selected: string[]) {
    setAnswers((all) => ({ ...all, [questionId]: selected }));
    setSaving((n) => n + 1);
    chain.current = chain.current.then(async () => {
      const r = await answerQuestion(attemptId, questionId, selected);
      setSaving((n) => n - 1);
      if (r.error || !r.state) {
        setUnsaved((all) => ({ ...all, [questionId]: selected }));
        setError("لم يُحفظ جوابك — تحقّق من اتصالك ثم اضغط «أعد الحفظ».");
        return;
      }
      if (r.state.status === "submitted") return onState(r);
      setUnsaved((all) => {
        const rest = { ...all };
        delete rest[questionId];
        return rest;
      });
      if (r.state.late) {
        setNote("لم يُقبل هذا الجواب — أُعيدت الورقة كما حفظها الخادم.");
        reload(await attemptState(attemptId));
      } else sync(r.state.secondsLeft);
    });
  }

  function resave() {
    setError(null);
    for (const [q, sel] of Object.entries(unsaved)) save(q, sel);
  }

  function go(i: number) {
    setAt(i);
    setNote(null);
    window.scrollTo({ top: 0 });
    if (visit.current) clearTimeout(visit.current);
    visit.current = setTimeout(() => void visitQuestion(attemptId, i + 1), 700);
  }

  async function toggleText(q: AttemptQuestion) {
    if (shown[q.id]) return setShown((s) => ({ ...s, [q.id]: false }));
    if (!(q.id in texts)) {
      const r = await questionText(attemptId, q.id);
      if (r.error) return setError(r.error);
      setTexts((t) => ({ ...t, [q.id]: r.text ?? null }));
    }
    setShown((s) => ({ ...s, [q.id]: true }));
  }

  function submit() {
    start(async () => {
      await chain.current;
      const r = await submitAttempt(attemptId);
      setConfirming(false);
      if (r.error) return setError(r.error);
      onState(r);
    });
  }

  const q = questions[at];
  if (!q) {
    return (
      <p role="alert" className={styles.error}>
        تعذّرت قراءة الاختبار — أعد تحميل الصفحة.
      </p>
    );
  }
  const picked = answers[q.id] ?? [];
  const multiple = q.type === "multiple";
  const answered = questions.filter((x) => (answers[x.id] ?? []).length > 0).length;
  const unanswered = questions.length - answered;
  const textId = `text-${q.id}`;

  function pick(id: string) {
    const next = multiple ? (picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]) : [id];
    if (!multiple && picked.length === 1 && picked[0] === id) return;
    save(q!.id, next);
  }

  return (
    <section className={styles.question} aria-label={initial.exam}>
      <div className={styles.bar}>
        <span>
          أجبت {formatNumber(answered)} من {formatNumber(questions.length)}
        </span>
        <span className={styles.saved} aria-live="polite">
          {saving > 0 ? "يُحفظ…" : Object.keys(unsaved).length > 0 ? "لم يُحفظ" : "حُفظ"}
        </span>
        {left !== null ? (
          <span
            className={left <= 300 ? styles.urgent : undefined}
            role="timer"
            aria-label={`الوقت الباقي ${durationText(Math.ceil(left / 60) * 60, formatNumber)}`}
          >
            {clockText(left, formatNumber)}
          </span>
        ) : null}
      </div>
      {left !== null && initial.secondsTotal ? (
        <progress className={styles.meter} max={initial.secondsTotal} value={left} aria-hidden />
      ) : null}

      <div className={styles.grid} role="group" aria-label="أسئلة الاختبار">
        {questions.map((x, i) => {
          const done = (answers[x.id] ?? []).length > 0;
          return (
            <button
              key={x.id}
              type="button"
              className={`${styles.cell} ${done ? styles.cellDone : ""} ${i === at ? styles.cellNow : ""}`}
              aria-current={i === at ? "step" : undefined}
              aria-label={`السؤال ${formatNumber(i + 1)}، ${done ? "أُجيب" : "لم يُجب"}`}
              onClick={() => go(i)}
            >
              {formatNumber(i + 1)}
            </button>
          );
        })}
      </div>

      {note ? (
        <p role="status" className={styles.warn}>
          {note}
        </p>
      ) : null}

      <p className={styles.where}>
        السؤال {formatNumber(at + 1)} من {formatNumber(questions.length)}
      </p>
      <h1 className={styles.text}>
        <UnitText text={q.text} />
      </h1>
      {multiple ? <p className={styles.hint}>اختر كل جوابٍ صحيح.</p> : null}

      <div className={styles.options} role={multiple ? "group" : "radiogroup"} aria-label="الخيارات">
        {q.options.map((o) => (
          <button
            key={o.id}
            type="button"
            role={multiple ? "checkbox" : "radio"}
            aria-checked={picked.includes(o.id)}
            className={`${styles.option} ${picked.includes(o.id) ? styles.picked : ""}`}
            disabled={left === 0}
            onClick={() => pick(o.id)}
          >
            <UnitText text={o.text} />
          </button>
        ))}
      </div>
      {picked.length > 0 && left !== 0 ? (
        <button type="button" className={styles.link} onClick={() => save(q.id, [])}>
          امسح اختياري
        </button>
      ) : null}

      {q.hasText ? (
        <div className={styles.reveal}>
          <button
            type="button"
            className={styles.link}
            aria-expanded={shown[q.id] === true}
            aria-controls={textId}
            onClick={() => void toggleText(q)}
          >
            {shown[q.id] ? "اطوِ الحديث" : "أظهر الحديث كاملاً"}
          </button>
          {shown[q.id] ? (
            <p id={textId} className={styles.hadith} lang="ar">
              {texts[q.id] ? <UnitText text={texts[q.id]!} /> : "لا نص لهذا السؤال."}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className={styles.steps}>
        <Button disabled={at === 0} onClick={() => go(at - 1)}>
          السابق
        </Button>
        <Button disabled={at === questions.length - 1} onClick={() => go(at + 1)}>
          التالي
        </Button>
      </div>
      <Button variant="primary" disabled={left === 0} onClick={() => setConfirming(true)}>
        سلّم الاختبار
      </Button>

      {error ? (
        <p role="alert" className={styles.error}>
          {error}{" "}
          {Object.keys(unsaved).length > 0 ? (
            <button type="button" className={styles.link} onClick={resave}>
              أعد الحفظ
            </button>
          ) : null}
        </p>
      ) : null}

      <Modal open={confirming} title="تسليم الاختبار" onClose={pending ? undefined : () => setConfirming(false)}>
        <p className={styles.confirmText}>
          {unanswered > 0
            ? `بقي ${questionsText(unanswered)} بلا جواب، ويُحسب ما لم تُجب عنه خطأً. تسلّم الآن؟`
            : "أجبت عن الأسئلة كلها. تسلّم الآن؟ لا تغيير بعد التسليم."}
        </p>
        <div className={styles.steps}>
          <Button variant="primary" pending={pending} onClick={submit}>
            سلّم الاختبار
          </Button>
          <Button disabled={pending} onClick={() => setConfirming(false)}>
            ارجع للأسئلة
          </Button>
        </div>
      </Modal>
    </section>
  );
}
