"use client";

import { useState, useTransition } from "react";
import { reportAction } from "@/components/shared/action-notice";
import { Button } from "@/components/shared/form";
import { Modal } from "@/components/shared/modal";
import { formatNumber } from "@/lib/format";
import type { TrialStats } from "@/lib/exams/trial";
import { announceTrial } from "./actions";
import styles from "./trial.module.css";

/** أرقام التجريبي بلا أسماء، وزرّ إعلانه للمشاركين (`adr/0073`). */
export function TrialView({
  programId,
  examId,
  name,
  stats,
  windowOpen,
}: {
  programId: string;
  examId: string;
  name: string;
  stats: TrialStats;
  windowOpen: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  const tiles: [string, number][] = [
    ["يحقّ لهم", stats.eligible],
    ["دخلوه", stats.participants],
    ["المحاولات", stats.attempts],
    ["انتهت", stats.finished],
    ["أسئلة عُلّمت", stats.marked],
    ["منها سليمة", stats.clean],
    ["مرات الفتح", stats.opened],
  ];

  return (
    <div className={styles.shell}>
      <h1>{name}</h1>
      <dl className={styles.tiles}>
        {tiles.map(([label, value]) => (
          <div key={label} className={styles.tile}>
            <dt>{label}</dt>
            <dd>{formatNumber(value)}</dd>
          </div>
        ))}
      </dl>

      {stats.byAttempts.length > 0 ? (
        <section>
          <h2>المشاركون بعدد محاولاتهم</h2>
          <ul className={styles.rows}>
            {stats.byAttempts.map((b) => (
              <li key={b.attempts}>
                {formatNumber(b.attempts)} {b.attempts === 1 ? "محاولة" : "محاولات"}: <b>{formatNumber(b.participants)}</b>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section>
        <h2>الأخطاء بأنواعها</h2>
        {stats.errors.length === 0 ? (
          <p className={styles.muted}>لا أخطاء معلَّمة بعد.</p>
        ) : (
          <ul className={styles.rows}>
            {stats.errors.map((e) => (
              <li key={e.label}>
                {e.label}: <b>{formatNumber(e.count)}</b>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2>الإعلان للمشاركين</h2>
        <p className={styles.muted}>
          يصل كلَّ مشاركٍ يحقّ له إشعارٌ في الجرس وعلى جهازه مرةً واحدة، وفي «رحلتي» بطاقة الاختبار. لا يُرسَل قبل فتح النافذة ولا
          بعد إغلاقها.
        </p>
        <Button variant="primary" disabled={!windowOpen || pending} onClick={() => setConfirming(true)}>
          أعلن الاختبار
        </Button>
        {!windowOpen ? <p className={styles.muted}>النافذة ليست مفتوحة الآن.</p> : null}
      </section>

      <Modal open={confirming} title="إعلان الاختبار" onClose={() => setConfirming(false)}>
        <p>
          سيصل إشعار «{name}» كلَّ مشاركٍ يحقّ له ({formatNumber(stats.eligible)}). الإشعار لا يُسحب بعد إرساله.
        </p>
        <Button
          variant="primary"
          pending={pending}
          onClick={() =>
            start(async () => {
              reportAction(await announceTrial(programId, examId));
              setConfirming(false);
            })
          }
        >
          أرسل الإعلان
        </Button>
      </Modal>
    </div>
  );
}
