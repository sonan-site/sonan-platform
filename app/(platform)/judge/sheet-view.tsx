"use client";

import { useState, useTransition } from "react";
import { Button, Field, Input } from "@/components/shared/form";
import { HadithAnswer } from "@/components/shared/hadith-answer";
import { Modal } from "@/components/shared/modal";
import { bumpMark, countMarks, toggleOpened } from "@/lib/exams/opening";
import { questionScore, type JudgeSheet } from "@/lib/exams/sheet";
import { formatNumber } from "@/lib/format";
import { approveSheet, markQuestion } from "./actions";
import styles from "./judge.module.css";

/**
 * ورقة التقييم — للمحكّم من جواله، ولمدير الاختبارات يُدخل ورقةً ورقية باسم
 * محكّمها (`judgeId` + سببٌ إلزامي). **كل نقرة تُحفظ في الخادم**، والشاشة تعرض
 * ما أرجعه لا ما ظنّته.
 */
export function SheetView({
  sessionId,
  participantId,
  judgeId,
  initial,
  onReplace,
}: {
  sessionId: string;
  participantId: string;
  /** فارغ = المحكّم بنفسه. وإلا فإدخالٌ عنه. */
  judgeId: string | null;
  initial: JudgeSheet;
  /** للإدارة وحدها: استبدال سؤالٍ لم يقيّمه أحد — يُرجع خطأً أو تُعاد الصفحة. */
  onReplace?: (questionId: string) => Promise<string | null>;
}) {
  const [sheet, setSheet] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const onBehalf = judgeId !== null;

  const evaluated = sheet.questions.filter((q) => q.evaluated).length;
  const all = evaluated === sheet.questions.length;

  function save(questionId: string, marked: string[], opened: number[] | null = null) {
    if (onBehalf && reason.trim().length < 3) {
      setError("اذكر سبب الإدخال عن المحكّم أولاً.");
      return;
    }
    start(async () => {
      const r = await markQuestion(sessionId, participantId, judgeId, questionId, marked, onBehalf ? reason.trim() : null, opened);
      if (r.error) setError(r.error);
      else if (r.sheet) {
        setError(null);
        setSheet(r.sheet);
      }
    });
  }

  function approve() {
    if (onBehalf && reason.trim().length < 3) {
      setConfirming(false);
      setError("اذكر سبب الاعتماد عن المحكّم أولاً.");
      return;
    }
    start(async () => {
      const r = await approveSheet(sessionId, participantId, judgeId, onBehalf ? reason.trim() : null);
      setConfirming(false);
      if (r.error) setError(r.error);
      else if (r.sheet) {
        setError(null);
        setSheet(r.sheet);
      }
    });
  }

  return (
    <div className={styles.sheet}>
      <header className={styles.who}>
        <h1>{sheet.participant.name}</h1>
        {sheet.participant.registrationNo !== null ? (
          <span className={styles.muted}>رقم التسجيل {formatNumber(sheet.participant.registrationNo)}</span>
        ) : null}
        <p className={styles.tally}>
          قُيِّم {formatNumber(evaluated)} من {formatNumber(sheet.questions.length)} · الدرجة{" "}
          <b>
            {formatNumber(sheet.total)} من {formatNumber(sheet.max)}
          </b>
        </p>
        {sheet.approved ? <p className={styles.locked}>اعتمدتَ هذا التقييم وأُقفل.</p> : null}
      </header>

      {onBehalf && !sheet.approved ? (
        <Field id="reason" label="سبب الإدخال عن المحكّم" required hint="يُسجَّل مع كل سؤالٍ تُدخله.">
          <Input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="تعطّل جوال المحكّم" />
        </Field>
      ) : null}

      <CriteriaGuide sheet={sheet} />

      <ol className={styles.questions}>
        {sheet.questions.map((q, i) => (
          <li key={q.id} className={`${styles.question} ${q.evaluated ? styles.evaluated : ""}`}>
            <p className={styles.qHead}>
              <span>
                {formatNumber(i + 1)}. {q.text}
              </span>
              <span className={styles.qScore}>
                {q.evaluated ? `${formatNumber(questionScore(q))} / ` : ""}
                {formatNumber(q.score)}
              </span>
            </p>
            {q.pattern ? <p className={styles.pattern}>{q.pattern}</p> : null}
            <HadithAnswer
              answer={q.answer}
              openingWords={q.openingWords}
              opened={q.opened}
              disabled={pending || sheet.approved}
              onToggle={sheet.approved ? undefined : (index) => save(q.id, q.marked, toggleOpened(q.opened, index))}
            />
            {q.openingWords && q.opened.length > 0 ? (
              <p className={styles.muted}>
                {q.openingDeduction
                  ? `الفتح: −${formatNumber(q.openingDeduction)} لكل حديث`
                  : "الفتح في هذا النمط بلا خصم"}
              </p>
            ) : null}

            <div className={styles.criteria} role="group" aria-label={`خصومات السؤال ${formatNumber(i + 1)}`}>
              {q.criteria.map((c) => {
                const times = countMarks(q.marked).get(c.id) ?? 0;
                return (
                  <span key={c.id} className={styles.counter}>
                    <button
                      type="button"
                      aria-pressed={times > 0}
                      className={`${styles.chip} ${times > 0 ? styles.chipOn : ""}`}
                      disabled={pending || sheet.approved || times >= 20}
                      onClick={() => save(q.id, bumpMark(q.marked, c.id, 1))}
                      title={c.description ?? undefined}
                    >
                      {c.label} −{formatNumber(c.value)}
                      {times > 1 ? ` ×${formatNumber(times)}` : ""}
                      {c.archived ? " (مؤرشف)" : ""}
                    </button>
                    {times > 0 && !sheet.approved ? (
                      <button
                        type="button"
                        className={styles.less}
                        disabled={pending}
                        aria-label={`أنقص «${c.label}» مرة`}
                        onClick={() => save(q.id, bumpMark(q.marked, c.id, -1))}
                      >
                        −
                      </button>
                    ) : null}
                  </span>
                );
              })}
              {onReplace && !q.evaluated && !sheet.approved ? (
                <button
                  type="button"
                  className={styles.chip}
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const failed = await onReplace(q.id);
                      setError(failed);
                    })
                  }
                >
                  استبدل السؤال
                </button>
              ) : null}
              {!q.evaluated ? (
                <button
                  type="button"
                  className={`${styles.chip} ${styles.clean}`}
                  disabled={pending || sheet.approved}
                  onClick={() => save(q.id, [])}
                >
                  بلا خصم
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ol>

      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}

      {!sheet.approved ? (
        <div className={styles.approveBar}>
          <Button variant="primary" disabled={!all || pending} onClick={() => setConfirming(true)}>
            اعتمد التقييم
          </Button>
          {!all ? <span className={styles.muted}>قيّم الأسئلة كلها أولاً.</span> : null}
        </div>
      ) : null}

      <Modal open={confirming} title="اعتماد التقييم" onClose={() => setConfirming(false)}>
        <p>
          درجة {sheet.participant.name}: {formatNumber(sheet.total)} من {formatNumber(sheet.max)}. بعد الاعتماد يُقفل
          التقييم، ولا يُعاد فتحه إلا من الإدارة.
        </p>
        <Button variant="primary" pending={pending} onClick={approve}>
          اعتمد
        </Button>
      </Modal>
    </div>
  );
}

/** ما يعنيه كل معيار (`adr/0069`) — مرّةً فوق الأسئلة، لا تحت كل سؤال. */
function CriteriaGuide({ sheet }: { sheet: JudgeSheet }) {
  const seen = new Map<string, { label: string; description: string }>();
  for (const q of sheet.questions) {
    for (const c of q.criteria) {
      if (c.description && !c.archived && !seen.has(c.id)) seen.set(c.id, { label: c.label, description: c.description });
    }
  }
  if (seen.size === 0) return null;
  return (
    <details className={styles.guide}>
      <summary>ما يعنيه كل معيار</summary>
      <dl>
        {[...seen.entries()].map(([id, c]) => (
          <div key={id}>
            <dt>{c.label}</dt>
            <dd>{c.description}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
