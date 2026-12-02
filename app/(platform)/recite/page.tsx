import Link from "next/link";
import { PlaceText } from "@/components/shared/place-text";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { canRecite, loadReciterSlots } from "@/lib/bookings/reciter";
import { slotWhen } from "@/lib/bookings/words";
import { createClient } from "@/lib/db/server";
import { formatNumber } from "@/lib/format";
import styles from "./recite.module.css";

const WINDOW = { before: "يُفتح الرصد يوم الموعد", open: "الرصد مفتوح", closed: "انقضت مهلة الرصد" } as const;

/** مواعيد المسمّع (adr/0066) — ما عُيّن فيه وحده، ومن رُصد له. القادم أولاً. */
export default async function RecitePage() {
  if (!(await canRecite())) return <ErrorState title="غير مصرَّح" body="شاشة التسميع للمسمّعين في المواعيد." />;

  const db = await createClient();
  const slots = await loadReciterSlots(db);
  if (!slots) return <ErrorState body="تعذّر جلب مواعيدك." />;

  return (
    <div className={styles.shell}>
      <h1>التسميع</h1>
      {slots.length === 0 ? (
        <EmptyState kind="no-data" title="لا مواعيد لك" body="تظهر هنا المواعيد التي تعيّنك فيها الإدارة مسمّعاً." />
      ) : (
        <ul className={styles.list}>
          {slots.map((s) => (
            <li key={s.slotId}>
              <Link
                href={`/recite/${s.slotId}`}
                className={`${styles.item} ${s.booked > 0 && s.recited === s.booked ? styles.itemDone : ""}`}
              >
                <span className={styles.itemName}>{s.typeName}</span>
                <span className={styles.muted}>
                  {slotWhen(s.startsAt, s.duration)} · <PlaceText place={s.place} linked={false} />
                </span>
                <span>
                  {s.queued ? `أنت المنفّذ ${formatNumber(s.executorNo)} · ` : ""}رُصد لـ{formatNumber(s.recited)} من{" "}
                  {formatNumber(s.booked)}
                </span>
                <span className={styles.muted}>{WINDOW[s.window]}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
