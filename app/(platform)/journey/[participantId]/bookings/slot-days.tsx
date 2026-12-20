"use client";

import { useId, useState } from "react";
import { Button } from "@/components/shared/form";
import { PlaceText } from "@/components/shared/place-text";
import { FEW_SEATS, firstOpenDay, slotDays } from "@/lib/bookings/slot-days";
import { counted, isWholeDay, SEATS, slotWhen } from "@/lib/bookings/words";
import { formatDateBoth, formatDateTime, formatTime } from "@/lib/format";
import type { BookableSlot } from "./bookings-view";
import styles from "./slot-days.module.css";

/**
 * مواعيد نوعٍ بالأيام (ق-٢٧): شريطٌ لكل يوم بمقاعده الباقية، يُفتح على ساعاته شبكةً بالفترات.
 * يُختار الموعد من الشبكة، ثم «احجز» في الشريط أسفلها يفتح تأكيد الحجز.
 */
export function SlotDays({
  slots,
  canBook,
  onBook,
}: {
  slots: BookableSlot[];
  /** بقي للمشارك رصيد. */
  canBook: boolean;
  onBook: (slot: BookableSlot) => void;
}) {
  const days = slotDays(slots);
  const [openDay, setOpenDay] = useState<string | null>(() => firstOpenDay(days));
  const [chosenId, setChosenId] = useState<string | null>(null);
  const uid = useId();
  // الحجز يجعل المختار «محجوزاً لك» بعد التحديث: فلا يبقى شريطه.
  const chosen = slots.find((s) => s.id === chosenId && s.open && s.seatsLeft > 0 && !s.mine && canBook) ?? null;

  return (
    <>
      <div className={styles.days}>
        {days.map((d) => {
          const expanded = openDay === d.key;
          const panel = `${uid}-${d.key}`;
          return (
            <div key={d.key} className={styles.day}>
              <button
                type="button"
                className={styles.head}
                aria-expanded={expanded}
                aria-controls={panel}
                onClick={() => setOpenDay(expanded ? null : d.key)}
              >
                <span className={styles.date}>{formatDateBoth(d.startsAt)}</span>
                <span className={styles.left}>
                  {d.seatsLeft === 0 ? "لا مقاعد باقية" : `باقٍ ${counted(d.seatsLeft, SEATS)}`}
                </span>
              </button>
              {expanded ? (
                <div id={panel} className={styles.body}>
                  {d.periods.map((p) => (
                    <section key={p[0]!.id} aria-label={periodLabel(p)}>
                      <p className={styles.period}>{periodLabel(p)}</p>
                      <div className={styles.grid}>
                        {p.map((s) => {
                          const full = s.seatsLeft === 0;
                          const state = s.mine
                            ? "محجوز لك"
                            : !s.open
                              ? "أُغلق"
                              : full
                                ? "اكتمل"
                                : counted(s.seatsLeft, SEATS);
                          const selectable = s.open && !full && !s.mine && canBook;
                          const cls = [
                            styles.slot,
                            s.mine ? styles.mine : "",
                            !s.mine && (full || !s.open) ? styles.full : "",
                            selectable && s.seatsLeft <= FEW_SEATS ? styles.few : "",
                            chosenId === s.id ? styles.chosen : "",
                          ]
                            .filter(Boolean)
                            .join(" ");
                          return (
                            <button
                              key={s.id}
                              type="button"
                              className={cls}
                              disabled={!selectable}
                              aria-pressed={chosenId === s.id}
                              aria-label={`${slotWhen(s.startsAt, s.duration)} — ${state}`}
                              onClick={() => setChosenId(chosenId === s.id ? null : s.id)}
                            >
                              <span className={styles.time}>
                                {isWholeDay(s.startsAt, s.duration) ? "طوال اليوم" : formatTime(s.startsAt)}
                              </span>
                              <span className={styles.seats}>{state}</span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <p className={styles.legend} aria-hidden>
        <span>
          <i /> متاح
        </span>
        <span className={styles.few}>
          <i /> مقاعد قليلة
        </span>
        <span className={styles.full}>
          <i /> اكتمل
        </span>
        <span className={styles.chosen}>
          <i /> اختيارك
        </span>
      </p>

      {chosen ? (
        <div className={styles.bar} role="region" aria-label="الموعد المختار">
          <div>
            <p className={styles.barWhen}>{slotWhen(chosen.startsAt, chosen.duration)}</p>
            <p className={styles.barPlace}>
              <PlaceText place={chosen.place} />
              {isWholeDay(chosen.startsAt, chosen.duration) ? ` · يُغلق حجزه ${formatDateTime(chosen.closesAt)}` : null}
            </p>
          </div>
          <Button variant="primary" onClick={() => onBook(chosen)}>
            احجز
          </Button>
        </div>
      ) : null}
    </>
  );
}

/** الفترة بمداها: «من ٤:٠٠ م إلى ٥:١٥ م» — أو اليوم كله لموعدٍ بلا وقت. */
function periodLabel(p: readonly BookableSlot[]): string {
  const first = p[0]!;
  const last = p.at(-1)!;
  if (isWholeDay(first.startsAt, first.duration)) return "طوال اليوم";
  if (first === last) return formatTime(first.startsAt);
  return `من ${formatTime(first.startsAt)} إلى ${formatTime(last.startsAt)}`;
}
