import Link from "next/link";
import { ErrorState } from "@/components/shared/states";
import { loadBookingSheet } from "@/lib/bookings/duties";
import { canRecite, loadReciterRoster } from "@/lib/bookings/reciter";
import { createClient } from "@/lib/db/server";
import { z } from "@/lib/validation/z";
import styles from "../../recite.module.css";
import { ReciteBooking } from "./recite-booking";

/** ورقة رصد طالبٍ للمسمّع (adr/0066): واجبات خطته، يرصد منها مدى، وما رُصد له في هذا الموعد. */
export default async function ReciteBookingPage({ params }: { params: Promise<{ slotId: string; bookingId: string }> }) {
  const { slotId, bookingId } = await params;
  if (!(await canRecite())) return <ErrorState title="غير مصرَّح" body="شاشة التسميع للمسمّعين في المواعيد." />;
  if (!z.uuid().safeParse(slotId).success || !z.uuid().safeParse(bookingId).success) {
    return <ErrorState body="حجز غير معروف." />;
  }

  const db = await createClient();
  const [roster, sheet] = await Promise.all([loadReciterRoster(db, slotId), loadBookingSheet(db, slotId, bookingId)]);
  const line = roster?.lines.find((l) => l.bookingId === bookingId);
  if (!roster || !line || !sheet) return <ErrorState body="تعذّر جلب الحجز — تحقّق أنك معيَّنٌ في موعده." />;

  return (
    <div className={styles.shell}>
      <p className={styles.back}>
        <Link href={`/recite/${slotId}`}>حاجزو الموعد</Link>
      </p>
      <div>
        <h1>{line.name}</h1>
        <p className={styles.muted}>
          {line.track} · {line.registrationNo}
        </p>
        {line.range ? <p>المخطط: {line.range}</p> : null}
        <p className={styles.muted}>{line.compare}</p>
        {roster.slot.window === "before" ? <p className={styles.muted}>يُفتح الرصد يوم الموعد.</p> : null}
        {roster.slot.window === "closed" ? (
          <p className={styles.muted}>انقضت مهلة الرصد — التصحيح الآن للإدارة.</p>
        ) : null}
      </div>
      {sheet.duties.length === 0 ? (
        <p className={styles.muted}>لا خطة لهذا الطالب الآن، فلا واجبات تُرصد.</p>
      ) : (
        <ReciteBooking
          slotId={slotId}
          bookingId={bookingId}
          duties={sheet.duties}
          records={sheet.records}
          open={roster.slot.window === "open"}
        />
      )}
    </div>
  );
}
