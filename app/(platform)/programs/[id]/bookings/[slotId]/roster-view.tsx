"use client";

import Link from "next/link";
import { PlaceText } from "@/components/shared/place-text";
import { Fragment, useState, useTransition } from "react";
import { reportAction } from "@/components/shared/action-notice";
import { DataTable, type Column } from "@/components/shared/data-table";
import { Button, Field, FormActions, Select, Textarea } from "@/components/shared/form";
import { Modal } from "@/components/shared/modal";
import { Chip, Chips, Muted, TabHead } from "@/components/shared/steps";
import type { Roster, RosterLine } from "@/lib/bookings/roster";
import { counted, PEOPLE, SEATS, slotWhen } from "@/lib/bookings/words";
import { formatDateTime, formatNumber } from "@/lib/format";
import { adminCancelBooking, setSlotReciter } from "../actions";
import styles from "./roster.module.css";

const FLAG = { color: "var(--color-danger)", fontSize: "var(--text-xs)" } as const;
const ABSENT = { color: "var(--color-danger)" } as const;
const SMALL = { color: "var(--color-text-muted)", fontSize: "var(--text-xs)" } as const;

type Person = { userId: string; name: string };

export function RosterView({
  programId,
  roster,
  canCancel,
  issuedAt,
  reciters,
  candidates,
}: {
  programId: string;
  roster: Roster;
  canCancel: boolean;
  issuedAt: string;
  /** المسمّعون المعيَّنون في الموعد برقم منفّذهم (adr/0066). */
  reciters: (Person & { executorNo: number })[];
  /** من يحمل صلاحية التسميع على البرنامج — للتعيين. */
  candidates: Person[];
}) {
  const { slot, type, lines, load } = roster;
  const [cancelling, setCancelling] = useState<RosterLine | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [busy, startTransition] = useTransition();
  const when = slotWhen(slot.startsAt, slot.duration);
  const reciterOf = (n: number) => reciters.find((r) => r.executorNo === n);
  const loadText = (x: (typeof load)[number]) => {
    const who = reciterOf(x.executor);
    return (
      `المنفّذ ${formatNumber(x.executor)}${who ? ` (${who.name})` : ""}: ${x.people === 0 ? "لا أحد" : counted(x.people, PEOPLE)}` +
      (type.rangeEnabled ? ` · ${x.unitsText}` : "")
    );
  };

  function assign(executorNo: number, userId: string | null) {
    startTransition(async () => {
      reportAction(await setSlotReciter(programId, slot.id, executorNo, userId));
    });
  }

  const columns: Column<RosterLine>[] = [];
  if (type.queued) {
    columns.push(
      { key: "queue", header: "الدور", align: "center", render: (l) => formatNumber(l.queue) },
      { key: "executor", header: "المنفّذ", align: "center", render: (l) => formatNumber(l.executor) },
    );
  }
  columns.push(
    { key: "name", header: "الاسم", primary: true, render: (l) => l.name },
    { key: "reg", header: "رقم التسجيل", render: (l) => l.registrationNo },
    {
      key: "track",
      header: "المسار",
      render: (l) => (
        <>
          {l.track}
          {l.trackChanged ? <span style={FLAG}> · تغيّر مساره بعد الحجز</span> : null}
        </>
      ),
    },
  );
  if (type.rangeEnabled) {
    columns.push(
      { key: "range", header: "المقدار", render: (l) => l.range ?? "—" },
      { key: "units", header: "الوحدات", align: "center", render: (l) => (l.units === null ? "—" : formatNumber(l.units)) },
    );
  }
  if (type.recitalEnabled) {
    columns.push({
      key: "result",
      header: "المسمَّع",
      render: (l) => (
        <>
          <Link href={`/programs/${programId}/bookings/${slot.id}/${l.bookingId}`} style={l.status === "absent" ? ABSENT : undefined}>
            {l.resultText}
          </Link>
          {l.recorders ? <span style={SMALL}> · رصده {l.recorders}</span> : null}
          {l.recitals.some((x) => x.planChanged) ? <span style={FLAG}> · تغيّرت خطته بعد الرصد</span> : null}
        </>
      ),
    });
  }
  if (canCancel) {
    columns.push({
      key: "cancel",
      header: "",
      render: (l) =>
        // الحجز المرصود لا يُلغى حتى يُحذف رصده (القاعدة تحرس ذلك أيضاً).
        l.recitals.length > 0 ? null : (
          <Button
            variant="danger"
            onClick={() => {
              setReason("");
              setError(undefined);
              setCancelling(l);
            }}
          >
            إلغاء
          </Button>
        ),
    });
  }

  const sheetHeads = [
    ...(type.queued ? ["الدور", "المنفّذ"] : []),
    "الاسم",
    "رقم التسجيل",
    "المسار",
    ...(type.rangeEnabled ? ["المقدار", "الوحدات"] : []),
    type.recitalEnabled ? "المسمَّع" : "الحضور",
  ];
  const gridClass = `grid${type.queued ? "Queued" : "Open"}${type.rangeEnabled ? "Range" : "Plain"}` as const;

  return (
    <>
      <p>
        <Link href={`/programs/${programId}/bookings`}>المواعيد</Link>
      </p>
      <TabHead
        title={`كشف ${type.name}`}
        lede={
          `${when} · ${slot.place}. ` +
          (type.queued
            ? "الدور بأسبقية الحجز، والتوزيع على المنفّذين بالتناوب، ويُعاد الترقيم عند كل إلغاء."
            : "الاستقبال بالأسبقية بلا أرقام، والمشرف الميداني ينظّم الحضور.") +
          (type.recitalEnabled ? " ومن لم يُرصد له شيءٌ حتى انقضاء المهلة فلم يسمّع." : "")
        }
      />
      <Chips>
        <Chip>
          حجز {formatNumber(lines.length)} من {counted(slot.capacity, SEATS)}
        </Chip>
        {type.queued ? load.map((x) => <Chip key={x.executor}>{loadText(x)}</Chip>) : null}
        {type.recitalEnabled ? (
          <Chip>
            المخطط {roster.totals.plannedText} — المسمَّع {roster.totals.recitedText}
          </Chip>
        ) : null}
        {type.recitalEnabled
          ? roster.byRecorder.map((r) => (
              <Chip key={r.name}>
                رصد {r.name}: {counted(r.people, PEOPLE)} · {r.unitsText}
              </Chip>
            ))
          : null}
      </Chips>

      {canCancel && type.recitalEnabled ? (
        <section aria-labelledby="reciters-head">
          <h2 id="reciters-head">المسمّعون</h2>
          {candidates.length === 0 && reciters.length === 0 ? (
            <Muted>
              لا حساب يحمل صلاحية «رصد التسميع في المواعيد المعيَّن فيها». أنشئ من «الإدارة» دوراً بها، وأسنده إلى
              المسمّعين على هذا البرنامج، ثم عيّنهم هنا.
            </Muted>
          ) : (
            <>
              {Array.from({ length: slot.executors }, (_, i) => i + 1).map((n) => {
                const current = reciterOf(n);
                const options =
                  current && !candidates.some((c) => c.userId === current.userId) ? [current, ...candidates] : candidates;
                return (
                  <Field key={n} id={`reciter-${n}`} label={`المسمّع ${formatNumber(n)}`}>
                    <Select
                      id={`reciter-${n}`}
                      value={current?.userId ?? ""}
                      disabled={busy}
                      onChange={(e) => assign(n, e.target.value === "" ? null : e.target.value)}
                    >
                      <option value="">بلا مسمّع</option>
                      {options.map((c) => (
                        <option key={c.userId} value={c.userId}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                );
              })}
              <Muted>
                يرى المسمّع كل حاجزي الموعد ويرصد لأيٍّ منهم واجباته، من أول يوم الموعد حتى انقضاء المهلة. وبعدها
                يصحّح المسؤول بسبب من «المسمَّع» في الجدول.
              </Muted>
            </>
          )}
        </section>
      ) : null}

      <FormActions>
        <Button variant="primary" onClick={() => window.print()} disabled={lines.length === 0}>
          اطبع الكشف
        </Button>
        <a href={`/programs/${programId}/bookings/${slot.id}/export`} download>
          صدّر ملف Excel
        </a>
      </FormActions>

      <DataTable
        columns={columns}
        rows={lines}
        rowKey={(l) => l.bookingId}
        total={lines.length}
        page={1}
        pageSize={Math.max(lines.length, 1)}
        searchable={false}
        empty={{ title: "لا حاجزين بعد", body: "يظهر هنا من يحجز من المشاركين." }}
      />
      <Muted>
        صدر الكشف {formatDateTime(issuedAt)}
        {type.queued ? " — من ينسحب أو يُلغى حجزه بعدها يتقدّم من خلفه." : "."}
      </Muted>

      {/* الورقة المطبوعة: الأعمدة كاملة، والخانة الأخيرة تُعلَّم باليد ما لم تُرصد. */}
      <section className={styles.sheet} aria-hidden>
        <div className={styles.sheetHead}>
          <span className={styles.sheetTitle}>كشف {type.name}</span>
          <span>
            {when} · <PlaceText place={slot.place} />
          </span>
          <span>صدر {formatDateTime(issuedAt)}</span>
        </div>
        <div className={`${styles.grid} ${styles[gridClass]}`}>
          {sheetHeads.map((h) => (
            <span key={h} className={styles.gridHead}>
              {h}
            </span>
          ))}
          {lines.map((l) => (
            <Fragment key={l.bookingId}>
              {type.queued ? (
                <>
                  <span>{formatNumber(l.queue)}</span>
                  <span>{formatNumber(l.executor)}</span>
                </>
              ) : null}
              <span>{l.name}</span>
              <span>{l.registrationNo}</span>
              <span>{l.trackChanged ? `${l.track} *` : l.track}</span>
              {type.rangeEnabled ? (
                <>
                  <span>{l.range ?? "—"}</span>
                  <span>{l.units === null ? "—" : formatNumber(l.units)}</span>
                </>
              ) : null}
              <span>{type.recitalEnabled && l.status !== "pending" ? l.resultText : ""}</span>
            </Fragment>
          ))}
        </div>
        {type.queued ? <p className={styles.load}>{load.map(loadText).join(" — ")}</p> : null}
        {lines.some((l) => l.trackChanged) ? (
          <p className={styles.load}>* تغيّر مساره بعد الحجز — المقدار من مساره حين حجز.</p>
        ) : null}
      </section>

      <Modal open={cancelling !== null} title="إلغاء الحجز" onClose={() => setCancelling(null)}>
        {cancelling ? (
          <>
            <p>
              إلغاء حجز {cancelling.name}
              {type.queued ? ` (الدور ${formatNumber(cancelling.queue)})` : ""}. يعود رصيده
              {type.queued ? "، ويتقدّم من خلفه في الدور" : ""}.
            </p>
            <Field id="cancel-reason" label="السبب" required error={error}>
              <Textarea id="cancel-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            <FormActions>
              <Button
                variant="danger"
                pending={busy}
                onClick={() =>
                  startTransition(async () => {
                    const result = await adminCancelBooking(cancelling.bookingId, programId, reason);
                    if (result.error) {
                      setError(result.error);
                      return;
                    }
                    reportAction(result);
                    setCancelling(null);
                  })
                }
              >
                ألغِ الحجز
              </Button>
              <Button onClick={() => setCancelling(null)}>تراجع</Button>
            </FormActions>
          </>
        ) : null}
      </Modal>
    </>
  );
}
