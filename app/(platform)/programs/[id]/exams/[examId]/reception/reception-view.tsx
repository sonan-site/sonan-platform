"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { reportAction } from "@/components/shared/action-notice";
import { Button, Field, Input, Select } from "@/components/shared/form";
import { Card, Cards, Chip, Chips, Muted, TabHead } from "@/components/shared/steps";
import type { FormState } from "@/lib/auth/form-state";
import { formatDateBoth, formatNumber, formatTime } from "@/lib/format";
import { receiveParticipant } from "../actions";
import styles from "../oral.module.css";

export type ReceptionSession = {
  id: string;
  name: string;
  scheduledAt: string;
  location: string;
  closed: boolean;
  /** الحاضرون المُسنَدون إليها. */
  assigned: number;
  /** من أُسند وحضر ولم تكتمل اعتمادات لجنته عليه بعد. */
  waiting: number;
};

export type ReceptionBooker = {
  bookingId: string;
  participantId: string;
  name: string;
  registrationNo: number;
  track: string;
  slotAt: string;
  /** جلسته في هذا الاختبار إن أُسند — من أي يوم. */
  sessionId: string | null;
  sessionName: string | null;
  absent: boolean;
  /** متأهلٌ بقرار الفرز — شرط الإسناد. */
  qualified: boolean;
};

type DirectRow = {
  participantId: string;
  name: string;
  registrationNo: number | null;
  track: string;
};

const DIRECT_LIMIT = 20;

export function ReceptionView({
  programId,
  examId,
  examName,
  days,
  day,
  sessions,
  bookers,
  direct,
  linked,
}: {
  programId: string;
  examId: string;
  examName: string;
  days: string[];
  day: string;
  sessions: ReceptionSession[];
  bookers: ReceptionBooker[];
  direct: DirectRow[];
  /** هل رُبط نوع حجزٍ بهذا الاختبار (adr/0079). */
  linked: boolean;
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [query, setQuery] = useState("");

  const run = (work: () => Promise<FormState>) =>
    start(async () => {
      reportAction(await work());
      router.refresh();
    });
  const assign = (sessionId: string, participantId: string) =>
    run(() => receiveParticipant(programId, examId, sessionId, participantId));

  // أقلّ الجلسات المفتوحة انتظاراً أولاً، ثم أقلّها إسناداً، ثم بترتيبها.
  const open = useMemo(
    () =>
      sessions
        .map((s, i) => ({ s, i }))
        .filter(({ s }) => !s.closed)
        .sort((a, b) => a.s.waiting - b.s.waiting || a.s.assigned - b.s.assigned || a.i - b.i)
        .map(({ s }) => s),
    [sessions],
  );
  const first = open[0];

  const slots = useMemo(() => {
    const groups = new Map<string, ReceptionBooker[]>();
    for (const b of bookers) groups.set(b.slotAt, [...(groups.get(b.slotAt) ?? []), b]);
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [bookers]);

  const matches = useMemo(() => {
    const q = query.trim();
    if (q.length < 2) return [];
    return direct
      .filter((d) => d.name.includes(q) || (d.registrationNo !== null && String(d.registrationNo).includes(q)))
      .slice(0, DIRECT_LIMIT);
  }, [direct, query]);

  const waitingTotal = bookers.filter((b) => b.sessionId === null).length;

  function assignControls(participantId: string, name: string) {
    if (!first) return <Muted>لا جلسة مفتوحة في هذا اليوم.</Muted>;
    const rest = open.slice(1);
    return (
      <span className={styles.decision}>
        <Button variant="primary" disabled={busy} onClick={() => assign(first.id, participantId)}>
          إلى {first.name}
        </Button>
        {rest.length > 0 ? (
          <Select
            aria-label={`لجنة أخرى لـ${name}`}
            value=""
            disabled={busy}
            onChange={(e) => e.target.value && assign(e.target.value, participantId)}
          >
            <option value="">أو لجنة أخرى…</option>
            {rest.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} — ينتظر {formatNumber(s.waiting)}
              </option>
            ))}
          </Select>
        ) : null}
      </span>
    );
  }

  return (
    <>
      <TabHead
        title={`استقبال ${examName}`}
        lede="من يصل من الحاجزين يُسنَد إلى لجنة، فتُسحب أسئلته لحظتها. الزر يقترح أقلّ اللجان انتظاراً، ولك غيرها. والغياب والنقل وإعادة السحب من صفحة الاختبار."
      />

      {days.length === 0 ? (
        <Muted>لا جلسات بعد — أنشئها من صفحة الاختبار، ثم يظهر هنا يومها.</Muted>
      ) : (
        <Chips>
          {days.map((d) =>
            d === day ? (
              <Chip key={d}>{formatDateBoth(`${d}T12:00:00+03:00`)}</Chip>
            ) : (
              <Link key={d} href={`/programs/${programId}/exams/${examId}/reception?day=${d}`}>
                {formatDateBoth(`${d}T12:00:00+03:00`)}
              </Link>
            ),
          )}
        </Chips>
      )}

      {sessions.length > 0 ? (
        <section aria-labelledby="sessions-head">
          <h2 id="sessions-head">اللجان</h2>
          <Chips>
            {sessions.map((s) => (
              <Chip key={s.id}>
                {s.name}: {s.closed ? "أُقفلت" : `ينتظر ${formatNumber(s.waiting)}`} · أُسند {formatNumber(s.assigned)}
              </Chip>
            ))}
          </Chips>
        </section>
      ) : null}

      <section aria-labelledby="bookers-head">
        <h2 id="bookers-head">الحاجزون ({formatNumber(bookers.length)})</h2>
        {!linked ? (
          <Muted>لا نوع حجزٍ مربوطاً بهذا الاختبار — اربطه من «المواعيد» بخيار «لمن تأهّل لاختبار».</Muted>
        ) : bookers.length === 0 ? (
          <Muted>لا حجوزات في هذا اليوم.</Muted>
        ) : (
          <>
            <Muted>لم يُسنَد بعد {formatNumber(waitingTotal)}.</Muted>
            <Cards>
              {slots.map(([at, rows]) => (
                <Card key={at} name={`موعد ${formatTime(at)}`} meta={`${formatNumber(rows.length)} حاجزين`}>
                  <ol className={styles.people}>
                    {rows.map((b) => (
                      <li key={b.bookingId} className={styles.person}>
                        <span className={styles.personName}>
                          {b.name} <span className={styles.muted}>· {b.track}</span>
                        </span>
                        {b.sessionId === null ? (
                          b.qualified ? (
                            assignControls(b.participantId, b.name)
                          ) : (
                            <span className={styles.pending}>لم يتأهل في الفرز — لا يُسنَد</span>
                          )
                        ) : (
                          <span className={b.absent ? styles.pending : styles.ok}>
                            {b.absent ? `غاب — ${b.sessionName}` : `في ${b.sessionName}`}
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                </Card>
              ))}
            </Cards>
          </>
        )}
      </section>

      <section aria-labelledby="direct-head">
        <h2 id="direct-head">إسناد بلا حجز</h2>
        <Muted>لمن نُسِّق له موعدٌ خارج الحجز (الأربعاء والخميس): المتأهلون الذين لم يُسنَدوا بعد.</Muted>
        <Field id="direct-q" label="ابحث بالاسم أو رقم التسجيل">
          <Input id="direct-q" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
        </Field>
        {query.trim().length >= 2 && matches.length === 0 ? <Muted>لا متأهل غير مُسنَد بهذا البحث.</Muted> : null}
        <ol className={styles.people}>
          {matches.map((d) => (
            <li key={d.participantId} className={styles.person}>
              <span className={styles.personName}>
                {d.name} <span className={styles.muted}>· {d.track}</span>
              </span>
              {assignControls(d.participantId, d.name)}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
