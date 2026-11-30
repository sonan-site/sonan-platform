"use client";

import { useState, useTransition } from "react";
import { reportAction } from "@/components/shared/action-notice";
import { Button, Field, FormActions, Textarea } from "@/components/shared/form";
import type { FormState } from "@/lib/auth/form-state";
import type { DutyLine, SheetRecord } from "@/lib/bookings/duties";
import { daysText } from "@/lib/bookings/recital";
import { formatDateTime, formatNumber } from "@/lib/format";
import styles from "./recital-sheet.module.css";

/**
 * ورقة رصد التسميع لحجزٍ واحد (adr/0066) — للمسمّع والإدارة: واجبات خطة الطالب، يُحدَّد منها مدى
 * بلمستين (أوله ثم آخره) فيُرصد «سمّعه»، وسطور ما رُصد في هذا الحجز بالتراجع عنها.
 * والإدارة يلزمها سببٌ لكل تصحيح.
 */
export function RecitalSheet({
  duties,
  records,
  canWrite,
  needsReason,
  onRecord,
  onUndo,
}: {
  duties: DutyLine[];
  records: SheetRecord[];
  canWrite: boolean;
  needsReason: boolean;
  onRecord: (fromDay: number, toDay: number, reason: string) => Promise<FormState>;
  onUndo: (recitalId: string, reason: string) => Promise<FormState>;
}) {
  const [from, setFrom] = useState<number | null>(null);
  const [to, setTo] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  // سبب الحذف منفصلٌ عن سبب الرصد، ويُكتب داخل تأكيده — فلا يُرسَل سببٌ قديم لم يكتبه المسؤول لهذا الحذف.
  const [undoReason, setUndoReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [confirmUndo, setConfirmUndo] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  const free = (day: number) => duties.find((d) => d.day === day)?.recitalId === null;
  const span = from !== null ? duties.filter((d) => d.day >= from && d.day <= (to ?? from)) : [];
  const blocked = span.some((d) => d.recitalId !== null);
  const units = span.reduce((sum, d) => sum + d.units, 0);

  // اللمسة الأولى أول المدى، والثانية آخره. ولمسةٌ قبل أوله أو بعد اكتماله تبدأ مدى جديداً.
  function tap(day: number) {
    if (!canWrite || !free(day)) return;
    setError(undefined);
    if (from === null || to !== null || day < from) {
      setFrom(day);
      setTo(null);
    } else {
      setTo(day);
    }
  }

  function run(work: () => Promise<FormState>, done: () => void) {
    startTransition(async () => {
      const result = await work();
      if (result.error) {
        setError(result.error);
        return;
      }
      reportAction(result);
      done();
    });
  }

  function openUndo(id: string) {
    setError(undefined);
    setUndoReason("");
    setConfirmUndo(id);
  }

  function closeUndo() {
    setError(undefined);
    setConfirmUndo(null);
  }

  const remaining = duties.filter((d) => d.recitalId === null).length;

  return (
    <div className={styles.sheet}>
      {records.length > 0 ? (
        <section aria-labelledby="records-head" className={styles.records}>
          <h2 id="records-head" className={styles.head}>
            ما رُصد في هذا الموعد
          </h2>
          <ul className={styles.list}>
            {records.map((r) => (
              <li key={r.id} className={styles.record}>
                <span className={styles.strong}>
                  {daysText([r])} · {r.unitsText}
                </span>
                <span className={styles.muted}>
                  {r.recorder ?? "—"} · {formatDateTime(r.recordedAt)}
                  {r.planChanged ? " · تغيّرت خطته بعده" : ""}
                </span>
                {canWrite ? (
                  confirmUndo === r.id ? (
                    <>
                      {needsReason ? (
                        <Field id={`undo-reason-${r.id}`} label="سبب الحذف" required>
                          <Textarea
                            id={`undo-reason-${r.id}`}
                            rows={2}
                            value={undoReason}
                            onChange={(e) => setUndoReason(e.target.value)}
                          />
                        </Field>
                      ) : null}
                      {error ? <p className={styles.error}>{error}</p> : null}
                      <span className={styles.row}>
                        <Button
                          variant="danger"
                          pending={busy}
                          onClick={() =>
                            run(
                              () => onUndo(r.id, undoReason),
                              () => {
                                setConfirmUndo(null);
                                setUndoReason("");
                              },
                            )
                          }
                        >
                          نعم، احذف الرصد
                        </Button>
                        <Button onClick={() => closeUndo()}>تراجع</Button>
                      </span>
                    </>
                  ) : (
                    <span className={styles.row}>
                      <Button onClick={() => openUndo(r.id)}>احذف هذا الرصد</Button>
                    </span>
                  )
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {canWrite ? (
        <section aria-labelledby="pick-head" className={styles.pick}>
          <h2 id="pick-head" className={styles.head}>
            رصد جديد
          </h2>
          <p className={styles.muted}>
            {from === null
              ? `المس أول واجبٍ سمّعه ثم آخره. باقٍ ${formatNumber(remaining)} من ${formatNumber(duties.length)}.`
              : `المحدد: ${daysText([{ fromDay: from, toDay: to ?? from }])}${blocked ? " — فيه واجبٌ رُصد من قبل" : ""}`}
          </p>
          {needsReason ? (
            <Field id="recital-reason" label="سبب التصحيح" required>
              <Textarea id="recital-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
          ) : null}
          {error && confirmUndo === null ? <p className={styles.error}>{error}</p> : null}
          <FormActions>
            <Button
              variant="primary"
              pending={busy}
              disabled={from === null || blocked}
              onClick={() =>
                from !== null &&
                run(
                  () => onRecord(from, to ?? from, reason),
                  () => {
                    setFrom(null);
                    setTo(null);
                    setReason("");
                  },
                )
              }
            >
              {from === null ? "سمّعه" : `سمّعه${units > 0 ? ` (${formatNumber(units)})` : ""}`}
            </Button>
            {from !== null ? (
              <Button
                onClick={() => {
                  setFrom(null);
                  setTo(null);
                }}
              >
                ألغِ التحديد
              </Button>
            ) : null}
          </FormActions>
        </section>
      ) : null}

      <ol className={styles.duties} aria-label="واجبات الخطة">
        {duties.map((d) => {
          const picked = from !== null && d.day >= from && d.day <= (to ?? from);
          const state = d.recitalId === null ? "" : d.thisBooking ? "رُصد هنا" : "رُصد من قبل";
          return (
            <li key={d.day}>
              <button
                type="button"
                className={styles.duty}
                data-picked={picked || undefined}
                data-done={d.recitalId !== null || undefined}
                disabled={!canWrite || d.recitalId !== null || busy}
                onClick={() => tap(d.day)}
              >
                <span className={styles.strong}>الواجب {formatNumber(d.day)}</span>
                <span className={styles.muted}>{d.text}</span>
                {state ? <span className={styles.state}>{state}</span> : null}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
