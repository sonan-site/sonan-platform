"use client";

import Link from "next/link";
import { Fragment, useState, useTransition } from "react";
import { reportAction } from "@/components/shared/action-notice";
import { DataTable, type Column } from "@/components/shared/data-table";
import { Button, Field, FormActions, Textarea } from "@/components/shared/form";
import { Modal } from "@/components/shared/modal";
import { Chip, Chips, Muted, TabHead } from "@/components/shared/steps";
import type { Roster, RosterLine } from "@/lib/bookings/roster";
import { counted, PEOPLE, SEATS } from "@/lib/bookings/words";
import { formatDateBoth, formatDateTime, formatNumber, formatTime } from "@/lib/format";
import { adminCancelBooking } from "../actions";
import styles from "./roster.module.css";

const FLAG = { color: "var(--color-danger)", fontSize: "var(--text-xs)" } as const;

export function RosterView({
  programId,
  roster,
  canCancel,
  issuedAt,
}: {
  programId: string;
  roster: Roster;
  canCancel: boolean;
  issuedAt: string;
}) {
  const { slot, type, lines, load } = roster;
  const [cancelling, setCancelling] = useState<RosterLine | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [busy, startTransition] = useTransition();
  const when = `${formatDateBoth(slot.startsAt)} — ${formatTime(slot.startsAt)}`;
  const loadText = (x: (typeof load)[number]) =>
    `المنفّذ ${formatNumber(x.executor)}: ${x.people === 0 ? "لا أحد" : counted(x.people, PEOPLE)}` +
    (type.rangeEnabled ? ` · ${x.unitsText}` : "");

  const columns: Column<RosterLine>[] = [
    { key: "queue", header: "الدور", align: "center", render: (l) => formatNumber(l.queue) },
    { key: "executor", header: "المنفّذ", align: "center", render: (l) => formatNumber(l.executor) },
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
  ];
  if (type.rangeEnabled) {
    columns.push(
      { key: "range", header: "المقدار", render: (l) => l.range ?? "—" },
      { key: "units", header: "الوحدات", align: "center", render: (l) => (l.units === null ? "—" : formatNumber(l.units)) },
    );
  }
  if (canCancel) {
    columns.push({
      key: "cancel",
      header: "",
      render: (l) => (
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

  const sheetHeads = ["الدور", "المنفّذ", "الاسم", "رقم التسجيل", "المسار", ...(type.rangeEnabled ? ["المقدار", "الوحدات"] : []), "الحضور"];

  return (
    <>
      <p>
        <Link href={`/programs/${programId}/bookings`}>المواعيد</Link>
      </p>
      <TabHead
        title={`كشف ${type.name}`}
        lede={`${when} · ${slot.place}. الدور بأسبقية الحجز، والتوزيع على المنفّذين بالتناوب، ويُعاد الترقيم عند كل إلغاء.`}
      />
      <Chips>
        <Chip>
          حجز {formatNumber(lines.length)} من {counted(slot.capacity, SEATS)}
        </Chip>
        {load.map((x) => (
          <Chip key={x.executor}>{loadText(x)}</Chip>
        ))}
      </Chips>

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
        empty={{ title: "لا حاجزين بعد", body: "يظهر هنا من يحجز من المشاركين بدوره ومنفّذه." }}
      />
      <Muted>صدر الكشف {formatDateTime(issuedAt)} — من ينسحب أو يُلغى حجزه بعدها يتقدّم من خلفه.</Muted>

      {/* الورقة المطبوعة: الأعمدة كاملة، والحضور خانةٌ تُعلَّم باليد. */}
      <section className={styles.sheet} aria-hidden>
        <div className={styles.sheetHead}>
          <span className={styles.sheetTitle}>كشف {type.name}</span>
          <span>
            {when} · {slot.place}
          </span>
          <span>صدر {formatDateTime(issuedAt)}</span>
        </div>
        <div className={`${styles.grid} ${type.rangeEnabled ? "" : styles.gridPlain}`}>
          {sheetHeads.map((h) => (
            <span key={h} className={styles.gridHead}>
              {h}
            </span>
          ))}
          {lines.map((l) => (
            <Fragment key={l.bookingId}>
              <span>{formatNumber(l.queue)}</span>
              <span>{formatNumber(l.executor)}</span>
              <span>{l.name}</span>
              <span>{l.registrationNo}</span>
              <span>{l.trackChanged ? `${l.track} *` : l.track}</span>
              {type.rangeEnabled ? (
                <>
                  <span>{l.range ?? "—"}</span>
                  <span>{l.units === null ? "—" : formatNumber(l.units)}</span>
                </>
              ) : null}
              <span />
            </Fragment>
          ))}
        </div>
        <p className={styles.load}>{load.map(loadText).join(" — ")}</p>
        {lines.some((l) => l.trackChanged) ? (
          <p className={styles.load}>* تغيّر مساره بعد الحجز — المقدار من مساره حين حجز.</p>
        ) : null}
      </section>

      <Modal open={cancelling !== null} title="إلغاء الحجز" onClose={() => setCancelling(null)}>
        {cancelling ? (
          <>
            <p>
              إلغاء حجز {cancelling.name} (الدور {formatNumber(cancelling.queue)}). يعود رصيده، ويتقدّم من خلفه في الدور.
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
