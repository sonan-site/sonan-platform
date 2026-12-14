"use client";

import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/shared/form";
import type { BookingNudge as Nudge } from "@/lib/bookings/nudge";
import { formatDateTime } from "@/lib/format";
import { claimFloating } from "./floating-claim";
import { useFloatingBar } from "./floating-bar";
import styles from "./install-invite.module.css";

/**
 * «إخفاء» دائمٌ للنوع **لهذه المشاركة** في هذا المتصفح — فإخوةٌ على جوالٍ واحد لا يُخفي أحدهم عن غيره
 * (المراجعة م٢)، ونوعٌ جديد يُعرض من جديد. والذاكرة إن حُجب التخزين.
 */
const hiddenInMemory = new Set<string>();
const keyOf = (n: Nudge) => `booking-nudge-hidden:${n.participantId}:${n.typeId}`;
function isHidden(n: Nudge): boolean {
  if (hiddenInMemory.has(keyOf(n))) return true;
  try {
    return window.localStorage.getItem(keyOf(n)) !== null;
  } catch {
    return false;
  }
}
function hide(n: Nudge) {
  hiddenInMemory.add(keyOf(n));
  try {
    window.localStorage.setItem(keyOf(n), "1");
  } catch {
    // التخزين محجوب: الذاكرة وحدها حتى يُعاد التحميل.
  }
}

const onBookingsPage = (path: string) => /^\/journey\/[^/]+\/bookings/.test(path);

/** من مسار GET لا إجراء خادم: لا يقف في طابور الموجِّه أمام تنقّل الطالب (المراجعة م٦). */
async function fetchNudges(): Promise<Nudge[]> {
  const res = await fetch("/api/booking-nudge", { cache: "no-store" });
  if (!res.ok) return [];
  const body = (await res.json()) as { nudges?: Nudge[] };
  return Array.isArray(body.nudges) ? body.nudges : [];
}

/**
 * بطاقة «مواعيد مفتوحة للحجز» (adr/0068 · قرار الراعي ٦ ديسمبر) — شريطٌ عائمٌ بشكل دعوة التثبيت، للطالب
 * الذي له نوعٌ مفتوح لم يحجز فيه. تختفي وحدها إذا حجز أو أُغلق الحجز أو اكتمل، و«إخفاء» دائمٌ للنوع.
 * وما دامت ظاهرةً تتأخّر دعوتا التثبيت والإشعارات (`floating-claim`).
 *
 * تُسأل بعد الرسم: عند الفتح، وعند الخروج من صفحة المواعيد (فمن حجز هناك لا تعود إليه). و«احجز» يُفرغها،
 * فلا تومض القديمة بعد الحجز (المراجعة م٣) — ومن دخل المواعيد من غيرها قد يراها لحظةً حتى يصل الجواب.
 */
export function BookingNudge() {
  const pathname = usePathname();
  const router = useRouter();
  const [nudge, setNudge] = useState<Nudge | null>(null);
  const asked = useRef(false);
  const wasOnBookings = useRef(false);
  const bar = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const here = onBookingsPage(pathname);
    const leaving = wasOnBookings.current && !here;
    wasOnBookings.current = here;
    if (here || (asked.current && !leaving)) return;
    asked.current = true;
    // لا إلغاء عند التنقّل: الشريط في التخطيط باقٍ، فالجواب المتأخّر يُعرض في الصفحة التالية (المراجعة ع٢).
    fetchNudges()
      .then((all) => setNudge(all.find((n) => !isHidden(n)) ?? null))
      .catch(() => setNudge(null));
  }, [pathname]);

  const shown = nudge !== null && !onBookingsPage(pathname);
  // قبل الرسم: فلا يجتمع شريطان ولو لحظة (المراجعة ع١).
  useLayoutEffect(() => {
    claimFloating(shown, "booking");
  }, [shown]);
  useEffect(() => () => claimFloating(false, "booking"), []);
  useFloatingBar(bar, shown);

  if (!shown || !nudge) return null;

  const book = () => {
    setNudge(null);
    router.push(`/journey/${nudge.participantId}/bookings`);
  };
  const dismiss = () => {
    hide(nudge);
    setNudge(null);
  };

  return (
    <aside ref={bar} className={styles.invite} aria-label="مواعيد مفتوحة للحجز">
      <Image className={styles.icon} src="/icons/icon-192.png" alt="" width={44} height={44} />
      <div className={styles.text}>
        <strong>{nudge.typeName} مفتوحة للحجز</strong>
        <span>يُغلق حجز أقرب موعدٍ {formatDateTime(nudge.closesAt)}.</span>
      </div>
      <div className={styles.actions}>
        <Button variant="primary" onClick={book}>
          احجز
        </Button>
        <Button onClick={dismiss}>إخفاء</Button>
      </div>
    </aside>
  );
}
