"use client";

import Link from "next/link";
import { PlaceText } from "@/components/shared/place-text";
import { useState, useTransition } from "react";
import { reportAction } from "@/components/shared/action-notice";
import { Button, Field, FormActions, Select } from "@/components/shared/form";
import { Modal } from "@/components/shared/modal";
import { Card, Cards, Chip, Chips, Messages, Muted, TabHead } from "@/components/shared/steps";
import { rangeUnits } from "@/lib/bookings/range";
import { counted, HOURS, isWholeDay, SEATS, slotWhen } from "@/lib/bookings/words";
import { countPhrase, type Material } from "@/lib/programs/material";
import { formatDateBoth, formatDateTime, formatNumber } from "@/lib/format";
import type { TrackShare } from "@/lib/plans/engine";
import { bookSlot, cancelMyBooking, changeMyBooking } from "./actions";

export type BookableSlot = {
  id: string;
  startsAt: string;
  duration: number;
  place: string;
  seatsLeft: number;
  /** قبل إغلاق الحجز. */
  open: boolean;
  closesAt: string;
  mine: boolean;
};

export type BookableType = {
  id: string;
  name: string;
  description: string;
  mode: "in_person" | "remote";
  quota: number | null;
  used: number;
  cutoffHours: number;
  rangeEnabled: boolean;
  rangeMax: number | null;
  slots: BookableSlot[];
};

export type MyBooking = {
  id: string;
  typeId: string;
  typeName: string;
  mode: "in_person" | "remote";
  rangeEnabled: boolean;
  slotId: string;
  startsAt: string;
  duration: number;
  place: string;
  from: number | null;
  to: number | null;
  units: number | null;
  range: string | null;
  queue: number | null;
  /** قبل الإغلاق: يُلغى ويُعدَّل. */
  changeable: boolean;
  closesAt: string;
  past: boolean;
  /** adr/0066: الدور للنوع بالترتيب وحده، ورصد التسميع لنوعٍ برصد — وإلا فارغ. */
  queued: boolean;
  result: string | null;
  absent: boolean;
};

type Unit = { sequence: number; label: string };

const ROW = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "var(--space-2) var(--space-3)",
  padding: "var(--space-3) 0",
  borderBlockStart: "1px solid var(--color-border)",
  fontSize: "var(--text-sm)",
} as const;
const ABSENT = { color: "var(--color-danger)" } as const;
const SUB = { color: "var(--color-text-subtle)", fontSize: "var(--text-xs)" } as const;
const END = { marginInlineStart: "auto", display: "flex", flexWrap: "wrap", gap: "var(--space-2)" } as const;
const SECTION = { marginBlockStart: "var(--space-6)" } as const;

const MODE_LABEL = { in_person: "حضوري", remote: "عن بعد" } as const;

function left(type: BookableType): number | null {
  return type.quota === null ? null : Math.max(0, type.quota - type.used);
}

/** «من» و«إلى» بنصّ الوحدة، وعددها قبل التأكيد. */
function RangePicker({
  units,
  material,
  share,
  max,
  from,
  to,
  onChange,
}: {
  units: Unit[];
  material: Material;
  share: TrackShare | null;
  max: number | null;
  from: number | null;
  to: number | null;
  onChange: (from: number | null, to: number | null) => void;
}) {
  const count = share && from !== null && to !== null ? rangeUnits(share, from, to) : null;
  const pick = (v: string) => (v === "" ? null : Number(v));
  return (
    <>
      <Field id="range-from" label="من" required>
        <Select id="range-from" value={from ?? ""} onChange={(e) => onChange(pick(e.target.value), to)}>
          <option value="">اختر</option>
          {units.map((u) => (
            <option key={u.sequence} value={u.sequence}>
              {u.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="range-to" label="إلى" required>
        <Select id="range-to" value={to ?? ""} onChange={(e) => onChange(from, pick(e.target.value))}>
          <option value="">اختر</option>
          {units.map((u) => (
            <option key={u.sequence} value={u.sequence}>
              {u.label}
            </option>
          ))}
        </Select>
      </Field>
      <p style={SUB}>
        {from === null || to === null
          ? max === null
            ? "اختر بداية المقدار ونهايته."
            : `اختر بداية المقدار ونهايته — ${countPhrase(material, max)} على الأكثر.`
          : count === null
            ? "النهاية قبل البداية."
            : `${countPhrase(material, count)}${max !== null && count > max ? ` — أكثر من الحدّ (${countPhrase(material, max)})` : ""}.`}
      </p>
    </>
  );
}

type Dialog =
  | { kind: "book"; type: BookableType; slot: BookableSlot }
  | { kind: "change"; booking: MyBooking; type: BookableType | null }
  | { kind: "cancel"; booking: MyBooking };

export function MyBookingsView({
  participantId,
  programName,
  types,
  mine,
  units,
  share,
  material,
}: {
  participantId: string;
  programName: string;
  types: BookableType[];
  mine: MyBooking[];
  units: Unit[];
  share: TrackShare | null;
  material: Material;
}) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [from, setFrom] = useState<number | null>(null);
  const [to, setTo] = useState<number | null>(null);
  const [slotId, setSlotId] = useState<string>("");
  const [error, setError] = useState<string | undefined>();
  const [busy, startTransition] = useTransition();

  const open = (d: Dialog, range: { from: number | null; to: number | null } = { from: null, to: null }) => {
    setFrom(range.from);
    setTo(range.to);
    setSlotId(d.kind === "change" ? d.booking.slotId : "");
    setError(undefined);
    setDialog(d);
  };
  const close = () => setDialog(null);
  const run = (work: () => Promise<{ error?: string; notice?: string }>) =>
    startTransition(async () => {
      const result = await work();
      if (result.error) {
        setError(result.error);
        return;
      }
      reportAction(result);
      close();
    });

  const upcoming = mine.filter((b) => !b.past);
  const past = mine.filter((b) => b.past);

  return (
    <>
      <p>
        <Link href={`/journey/${participantId}`}>اليوم</Link>
      </p>
      <TabHead title="المواعيد" lede={`مواعيد ${programName} القابلة للحجز، وحجوزاتك فيها.`} />

      <section aria-label="حجوزاتي">
        <h2>حجوزاتي</h2>
        {upcoming.length === 0 ? <Muted>لا حجوزات قادمة لك.</Muted> : null}
        <Cards>
          {upcoming.map((b) => (
            <Card
              key={b.id}
              name={b.typeName}
              meta={b.queue === null || !b.queued ? undefined : `دورك ${formatNumber(b.queue)}`}
            >
              <p>
                {slotWhen(b.startsAt, b.duration)}
              </p>
              <p style={SUB}>
                {MODE_LABEL[b.mode]} · <PlaceText place={b.place} />
              </p>
              {b.range ? <p>{b.range}</p> : null}
              {b.changeable ? (
                <>
                  <p style={SUB}>تقدر على الإلغاء والتعديل حتى {formatDateTime(b.closesAt)}.</p>
                  <FormActions>
                    <Button
                      onClick={() =>
                        open(
                          { kind: "change", booking: b, type: types.find((t) => t.id === b.typeId) ?? null },
                          { from: b.from, to: b.to },
                        )
                      }
                    >
                      عدّل
                    </Button>
                    <Button variant="danger" onClick={() => open({ kind: "cancel", booking: b })}>
                      ألغِ الحجز
                    </Button>
                  </FormActions>
                </>
              ) : (
                <p style={SUB}>أُغلق الإلغاء والتعديل — للاعتذار راجع إدارة البرنامج.</p>
              )}
            </Card>
          ))}
        </Cards>
      </section>

      {types.length === 0 ? (
        <section style={SECTION}>
          <Muted>لا مواعيد مفتوحة للحجز الآن.</Muted>
        </section>
      ) : null}

      {types.map((t) => {
        const remaining = left(t);
        return (
          <section key={t.id} style={SECTION} aria-label={t.name}>
            <h2>{t.name}</h2>
            {t.description ? <p style={SUB}>{t.description}</p> : null}
            <Chips>
              <Chip>{MODE_LABEL[t.mode]}</Chip>
              <Chip>
                {remaining === null
                  ? "رصيدك بلا حد"
                  : `رصيدك ${formatNumber(remaining)} من ${formatNumber(t.quota ?? 0)}`}
              </Chip>
              <Chip>يُغلق الحجز قبل الموعد بـ{counted(t.cutoffHours, HOURS)}</Chip>
            </Chips>
            {t.slots.map((s) => {
              const full = s.seatsLeft === 0;
              const reason = s.mine
                ? "محجوز لك"
                : !s.open
                  ? "أُغلق الحجز"
                  : full
                    ? "اكتمل"
                    : remaining === 0
                      ? "استنفدتَ رصيدك"
                      : null;
              return (
                <div key={s.id} style={ROW}>
                  <span>
                    {slotWhen(s.startsAt, s.duration)}
                  </span>
                  <span style={SUB}><PlaceText place={s.place} /></span>
                  {/* الموعد بلا وقت يبدأ منتصف الليل، فـ«قبل الموعد بكذا» توهم وقتاً آخر: يُعرض إغلاقه نصاً. */}
                  {isWholeDay(s.startsAt, s.duration) && s.open ? (
                    <span style={SUB}>يُغلق حجزه {formatDateTime(s.closesAt)}</span>
                  ) : null}
                  <span style={SUB}>
                    {full ? "لا مقاعد باقية" : `باقٍ ${counted(s.seatsLeft, SEATS)}`}
                  </span>
                  <span style={END}>
                    {reason ? (
                      <span style={SUB}>{reason}</span>
                    ) : (
                      <Button variant="primary" onClick={() => open({ kind: "book", type: t, slot: s })}>
                        احجز
                      </Button>
                    )}
                  </span>
                </div>
              );
            })}
          </section>
        );
      })}

      {past.length > 0 ? (
        <section style={SECTION} aria-label="مواعيد مضت">
          <h2>مواعيد مضت</h2>
          {past.map((b) => (
            <div key={b.id} style={ROW}>
              <span>
                {b.typeName} · {formatDateBoth(b.startsAt)}
              </span>
              {b.range ? <span style={SUB}>{b.range}</span> : null}
              {b.result ? <span style={b.absent ? ABSENT : undefined}>التسميع: {b.result}</span> : null}
            </div>
          ))}
        </section>
      ) : null}

      <Modal
        open={dialog !== null}
        title={dialog?.kind === "book" ? "تأكيد الحجز" : dialog?.kind === "change" ? "تعديل الحجز" : "إلغاء الحجز"}
        onClose={close}
      >
        {dialog?.kind === "book" ? (
          <>
            <p>
              {dialog.type.name}: {slotWhen(dialog.slot.startsAt, dialog.slot.duration)} ·{" "}
              <PlaceText place={dialog.slot.place} />
            </p>
            {dialog.type.rangeEnabled ? (
              <RangePicker
                units={units}
                material={material}
                share={share}
                max={dialog.type.rangeMax}
                from={from}
                to={to}
                onChange={(f, t) => {
                  setFrom(f);
                  setTo(t);
                }}
              />
            ) : null}
            {left(dialog.type) !== null ? (
              <p style={SUB}>يُخصم من رصيدك موعدٌ واحد، ويعود إن ألغيت قبل الإغلاق.</p>
            ) : null}
            <Messages state={{ error }} />
            <FormActions>
              <Button
                variant="primary"
                pending={busy}
                onClick={() =>
                  run(() =>
                    bookSlot({
                      participantId,
                      slotId: dialog.slot.id,
                      from: dialog.type.rangeEnabled ? from : null,
                      to: dialog.type.rangeEnabled ? to : null,
                    }),
                  )
                }
              >
                أكّد الحجز
              </Button>
              <Button onClick={close}>تراجع</Button>
            </FormActions>
          </>
        ) : null}

        {dialog?.kind === "change" ? (
          <>
            <Field id="change-slot" label="الموعد">
              <Select id="change-slot" value={slotId} onChange={(e) => setSlotId(e.target.value)}>
                <option value={dialog.booking.slotId}>
                  {slotWhen(dialog.booking.startsAt, dialog.booking.duration)} (موعدك الحالي)
                </option>
                {(dialog.type?.slots ?? [])
                  .filter((s) => s.id !== dialog.booking.slotId && s.open && !s.mine && s.seatsLeft > 0)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {slotWhen(s.startsAt, s.duration)}
                    </option>
                  ))}
              </Select>
            </Field>
            {slotId !== dialog.booking.slotId ? (
              <p style={SUB}>بالنقل تأخذ آخر دورٍ في الموعد الجديد، ولا تخسر موعدك الحالي إن تعذّر النقل.</p>
            ) : null}
            {dialog.booking.rangeEnabled ? (
              <RangePicker
                units={units}
                material={material}
                share={share}
                max={dialog.type?.rangeMax ?? null}
                from={from}
                to={to}
                onChange={(f, t) => {
                  setFrom(f);
                  setTo(t);
                }}
              />
            ) : null}
            <Messages state={{ error }} />
            <FormActions>
              <Button
                variant="primary"
                pending={busy}
                onClick={() =>
                  run(() =>
                    changeMyBooking({
                      participantId,
                      bookingId: dialog.booking.id,
                      currentSlotId: dialog.booking.slotId,
                      slotId,
                      from: dialog.booking.rangeEnabled ? from : null,
                      to: dialog.booking.rangeEnabled ? to : null,
                    }),
                  )
                }
              >
                احفظ التعديل
              </Button>
              <Button onClick={close}>تراجع</Button>
            </FormActions>
          </>
        ) : null}

        {dialog?.kind === "cancel" ? (
          <>
            <p>
              إلغاء حجزك في {dialog.booking.typeName} يوم {formatDateBoth(dialog.booking.startsAt)}. يعود الموعد إلى رصيدك،
              ويتقدّم من خلفك في الدور.
            </p>
            <Messages state={{ error }} />
            <FormActions>
              <Button
                variant="danger"
                pending={busy}
                onClick={() => run(() => cancelMyBooking(participantId, dialog.booking.id))}
              >
                ألغِ الحجز
              </Button>
              <Button onClick={close}>تراجع</Button>
            </FormActions>
          </>
        ) : null}
      </Modal>
    </>
  );
}
