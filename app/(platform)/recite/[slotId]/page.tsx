import Link from "next/link";
import { PlaceText } from "@/components/shared/place-text";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { canRecite, loadReciterRoster, type ReciterLine } from "@/lib/bookings/reciter";
import { slotWhen } from "@/lib/bookings/words";
import { createClient } from "@/lib/db/server";
import { formatNumber } from "@/lib/format";
import { z } from "@/lib/validation/z";
import styles from "../recite.module.css";

const NOTE = {
  before: "يُفتح الرصد يوم الموعد.",
  open: "",
  closed: "انقضت مهلة الرصد — التصحيح الآن للإدارة.",
} as const;

/** حاجزو الموعد للمسمّع (adr/0066): كلهم، ومن في دوره أولاً — ويفتح أيّهم ليرصد واجباته. */
export default async function ReciteSlotPage({ params }: { params: Promise<{ slotId: string }> }) {
  const { slotId } = await params;
  if (!(await canRecite())) return <ErrorState title="غير مصرَّح" body="شاشة التسميع للمسمّعين في المواعيد." />;
  if (!z.uuid().safeParse(slotId).success) return <ErrorState body="موعد غير معروف." />;

  const db = await createClient();
  const sheet = await loadReciterRoster(db, slotId);
  if (!sheet) return <ErrorState body="تعذّر جلب الموعد — تحقّق أنك معيَّنٌ فيه." />;
  const { slot, lines } = sheet;
  const mine = lines.filter((l) => l.mine);
  const others = lines.filter((l) => !l.mine);

  const card = (l: ReciterLine) => (
    <li key={l.bookingId}>
      <Link
        href={`/recite/${slotId}/${l.bookingId}`}
        className={`${styles.item} ${l.mine ? styles.mine : ""} ${l.status === "recited" ? styles.itemDone : ""}`}
      >
        <span className={styles.itemName}>
          {slot.queued ? `${formatNumber(l.queue)}. ` : ""}
          {l.name}
        </span>
        <span className={styles.muted}>
          {slot.queued ? `المنفّذ ${formatNumber(l.executor)} · ` : ""}
          {l.track} · {l.registrationNo}
        </span>
        {l.range ? <span>{l.range}</span> : null}
        <span className={`${styles.result} ${l.status === "absent" ? styles.absent : ""}`}>{l.resultText}</span>
        <span className={styles.muted}>{l.compare}</span>
      </Link>
    </li>
  );

  return (
    <div className={styles.shell}>
      <p className={styles.back}>
        <Link href="/recite">مواعيدي</Link>
      </p>
      <div>
        <h1>{slot.typeName}</h1>
        <p className={styles.muted}>
          {slotWhen(slot.startsAt, slot.duration)} · <PlaceText place={slot.place} />
        </p>
        {NOTE[slot.window] ? <p className={styles.muted}>{NOTE[slot.window]}</p> : null}
      </div>
      {lines.length === 0 ? (
        <EmptyState kind="no-data" title="لا حاجزين" body="يظهر هنا من حجز في هذا الموعد." />
      ) : (
        <>
          {mine.length > 0 ? <p className={styles.divider}>في دورك ({formatNumber(mine.length)})</p> : null}
          <ul className={styles.list}>{mine.map(card)}</ul>
          {mine.length > 0 && others.length > 0 ? (
            <p className={styles.divider}>بقية الحاجزين ({formatNumber(others.length)})</p>
          ) : null}
          <ul className={styles.list}>{others.map(card)}</ul>
        </>
      )}
    </div>
  );
}
