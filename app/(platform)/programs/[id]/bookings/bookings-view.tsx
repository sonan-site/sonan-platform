"use client";

import Link from "next/link";
import { PlaceText } from "@/components/shared/place-text";
import { useActionState, useState, useTransition } from "react";
import { ActionForm } from "@/components/shared/action-form";
import { reportAction } from "@/components/shared/action-notice";
import { DateField } from "@/components/shared/date-field";
import { Button, Field, FormActions, Input, Select, Textarea } from "@/components/shared/form";
import { Modal } from "@/components/shared/modal";
import { Card, Cards, Chip, Chips, Messages, Muted, TabHead } from "@/components/shared/steps";
import { EMPTY_FORM_STATE, type FormState } from "@/lib/auth/form-state";
import { formatDateBoth, formatNumber, toDateInput, toTimeInput } from "@/lib/format";
import { counted, EXECUTORS, HOURS, isWholeDay, slotWhen } from "@/lib/bookings/words";
import { archiveBookingSlot, archiveBookingType, saveBookingSlot, saveBookingType } from "./actions";

export type TypeRow = {
  id: string;
  name: string;
  description: string;
  visible: boolean;
  mode: "in_person" | "remote";
  quota: number | null;
  cutoffHours: number;
  /** فارغة = كل المسارات. */
  trackIds: string[];
  rangeEnabled: boolean;
  rangeMax: number | null;
  executors: number;
  /** adr/0066: بالترتيب أو بالأسبقية، ورصد التسميع ومهلة تعديله. */
  reception: "queued" | "first_come";
  recitalEnabled: boolean;
  recitalEditHours: number;
  /** adr/0079: اختبارٌ شفهي يُشترط التأهل له — فارغ = بلا شرط. */
  examId: string | null;
};

export type SlotRow = {
  id: string;
  typeId: string;
  startsAt: string;
  duration: number;
  place: string;
  capacity: number;
  executors: number | null;
  booked: number;
};

const ROW = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "var(--space-2) var(--space-3)",
  padding: "var(--space-3) 0",
  borderBlockStart: "1px solid var(--color-border)",
  fontSize: "var(--text-sm)",
} as const;
const SUB = { color: "var(--color-text-subtle)", fontSize: "var(--text-xs)" } as const;
const SPACER = { marginInlineStart: "auto", display: "flex", flexWrap: "wrap", gap: "var(--space-2)" } as const;
const CHECK = { display: "flex", alignItems: "center", gap: "var(--space-2)" } as const;

const MODE_LABEL = { in_person: "حضوري", remote: "عن بعد" } as const;

/** النافذة تُغلق بنجاح حفظها: مفتوحةٌ ما لم يُحفظ ما فُتحت له (نمط الأسئلة الشائعة). */
function useSaveModal<T>(action: (prev: FormState, form: FormData) => Promise<FormState>) {
  const [state, formAction, pending] = useActionState(action, EMPTY_FORM_STATE);
  const [target, setTarget] = useState<T | null>(null);
  const [submitted, setSubmitted] = useState<T | null>(null);
  const shown = submitted !== null && submitted === target ? state : EMPTY_FORM_STATE;
  return {
    state: shown,
    formAction,
    pending,
    target,
    open: target !== null && !shown.notice,
    notice: submitted !== null && submitted === target ? state.notice : undefined,
    show: (t: T) => {
      setSubmitted(null);
      setTarget(t);
    },
    close: () => setTarget(null),
    mark: () => setSubmitted(target),
  };
}

function TypeFields({
  type,
  state,
  tracks,
  exams,
}: {
  type: TypeRow | null;
  state: FormState;
  tracks: { id: string; name: string }[];
  exams: { id: string; name: string }[];
}) {
  const id = (n: string) => `type-${type?.id ?? "new"}-${n}`;
  const err = state.fieldErrors ?? {};
  return (
    <>
      <Field id={id("name")} label="الاسم الظاهر للمشارك" required error={err["name"]} span="full">
        <Input id={id("name")} name="name" defaultValue={type?.name ?? ""} placeholder="جلسات التسميع" required />
      </Field>
      <Field id={id("desc")} label="الوصف المختصر" error={err["description"]} span="full">
        <Textarea id={id("desc")} name="description" rows={2} defaultValue={type?.description ?? ""} />
      </Field>
      <Field id={id("mode")} label="الشكل" error={err["mode"]}>
        <Select id={id("mode")} name="mode" defaultValue={type?.mode ?? "in_person"}>
          <option value="in_person">حضوري</option>
          <option value="remote">عن بعد</option>
        </Select>
      </Field>
      <Field id={id("visible")} label="ظاهر للمشاركين" hint="المخفي لا يراه أحد ولا يُحجز">
        <input id={id("visible")} name="visible" type="checkbox" defaultChecked={type?.visible ?? false} />
      </Field>
      <Field id={id("quota")} label="الرصيد لكل مشارك" hint="عدد الحجوزات المسموحة — فارغ بلا حد" error={err["quota"]}>
        <Input id={id("quota")} name="quota" numeric latin defaultValue={type?.quota ?? ""} />
      </Field>
      <Field id={id("cutoff")} label="إغلاق الحجز والإلغاء" hint="قبل الموعد بعدد ساعات" required error={err["cutoffHours"]}>
        <Input id={id("cutoff")} name="cutoffHours" numeric latin defaultValue={type?.cutoffHours ?? 24} required />
      </Field>
      <Field id={id("exec")} label="عدد المنفّذين" hint="من يستقبلون الحاجزين (المسمّعون)" required error={err["executors"]}>
        <Input id={id("exec")} name="executors" numeric latin defaultValue={type?.executors ?? 1} required />
      </Field>
      <Field id={id("reception")} label="طريقة الاستقبال" hint="بالترتيب: رقم دور وتوزيع على المنفّذين · بالأسبقية: بلا أرقام">
        <Select id={id("reception")} name="reception" defaultValue={type?.reception ?? "queued"}>
          <option value="queued">بالترتيب</option>
          <option value="first_come">بالأسبقية</option>
        </Select>
      </Field>
      <Field id={id("recital")} label="رصد التسميع" hint="يرصد المسمّعون واجبات الطالب في الموعد">
        <input id={id("recital")} name="recitalEnabled" type="checkbox" defaultChecked={type?.recitalEnabled ?? false} />
      </Field>
      <Field id={id("edit")} label="مهلة تعديل الرصد" hint="ساعات بعد انتهاء الموعد، ثم للإدارة بسبب" required error={err["recitalEditHours"]}>
        <Input id={id("edit")} name="recitalEditHours" numeric latin defaultValue={type?.recitalEditHours ?? 24} required />
      </Field>
      <Field id={id("tracks")} label="من يحق له الحجز" hint="لا تختر شيئاً = كل المسجّلين في البرنامج" span="full">
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)" }}>
          {tracks.map((t) => (
            <label key={t.id} style={CHECK}>
              <input type="checkbox" name="trackIds" value={t.id} defaultChecked={type?.trackIds.includes(t.id) ?? false} />
              {t.name}
            </label>
          ))}
        </div>
      </Field>
      <Field id={id("range")} label="حقل المقدار" hint="يختار المشارك من وحدة إلى وحدة من مادة مساره">
        <input id={id("range")} name="rangeEnabled" type="checkbox" defaultChecked={type?.rangeEnabled ?? false} />
      </Field>
      <Field id={id("max")} label="الحد الأقصى للوحدات" hint="فارغ بلا حد" error={err["rangeMax"]}>
        <Input id={id("max")} name="rangeMax" numeric latin defaultValue={type?.rangeMax ?? ""} />
      </Field>
      {exams.length || type?.examId ? (
        <Field id={id("exam")} label="لمن تأهّل لاختبار" hint="لا يرى المواعيد ولا يحجزها ولا يُشعَر بفتحها إلا المتأهل الآن" error={err["examId"]}>
          <Select id={id("exam")} name="examId" defaultValue={type?.examId ?? ""}>
            <option value="">بلا شرط</option>
            {/* الربط القائم يبقى خياراً ولو خرج اختباره من القائمة — فلا يُفكّ بحفظٍ لم يقصده. */}
            {type?.examId && !exams.some((e) => e.id === type.examId) ? (
              <option value={type.examId}>الاختبار المربوط حالياً</option>
            ) : null}
            {exams.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
    </>
  );
}

function SlotFields({ slot, state }: { slot: SlotRow | null; state: FormState }) {
  const id = (n: string) => `slot-${slot?.id ?? "new"}-${n}`;
  const err = state.fieldErrors ?? {};
  const wasWholeDay = slot ? isWholeDay(slot.startsAt, slot.duration) : false;
  const [wholeDay, setWholeDay] = useState(wasWholeDay);
  return (
    <>
      <Field id={id("day")} label="التاريخ" required error={err["day"]}>
        <DateField id={id("day")} name="day" kind="event" defaultValue={slot ? toDateInput(slot.startsAt) : ""} invalid={!!err["day"]} />
      </Field>
      <Field id={id("whole")} label="بلا وقت" hint="الموعد اليوم كله، والأسبقية لمن حضر">
        <input id={id("whole")} name="wholeDay" type="checkbox" checked={wholeDay} onChange={(e) => setWholeDay(e.target.checked)} />
      </Field>
      {wholeDay ? null : (
        <>
          <Field id={id("time")} label="وقت البدء" hint="بتوقيت الرياض" required error={err["time"]}>
            <Input id={id("time")} name="time" type="time" latin defaultValue={slot && !wasWholeDay ? toTimeInput(slot.startsAt) : ""} required />
          </Field>
          <Field id={id("dur")} label="المدة بالدقائق" required error={err["duration"]}>
            <Input id={id("dur")} name="duration" numeric latin defaultValue={slot && !wasWholeDay ? slot.duration : 120} required />
          </Field>
        </>
      )}
      <Field id={id("cap")} label="السعة" hint="أقصى عدد للحاجزين" required error={err["capacity"]}>
        <Input id={id("cap")} name="capacity" numeric latin defaultValue={slot?.capacity ?? ""} required />
      </Field>
      <Field id={id("place")} label="المكان أو الرابط" required error={err["place"]} span="full">
        <Input id={id("place")} name="place" defaultValue={slot?.place ?? ""} required />
      </Field>
      <Field id={id("exec")} label="عدد المنفّذين في هذا الموعد" hint="فارغ = يرث قيمة النوع" error={err["executors"]}>
        <Input id={id("exec")} name="executors" numeric latin defaultValue={slot?.executors ?? ""} />
      </Field>
    </>
  );
}

export function BookingsView({
  programId,
  types,
  slots,
  tracks,
  exams,
  canRoster,
}: {
  programId: string;
  types: TypeRow[];
  slots: SlotRow[];
  tracks: { id: string; name: string }[];
  /** الاختبارات الشفهية — لشرط التأهل (adr/0079). */
  exams: { id: string; name: string }[];
  canRoster: boolean;
}) {
  const typeModal = useSaveModal<TypeRow | "new">(saveBookingType);
  const slotModal = useSaveModal<{ type: TypeRow; slot: SlotRow | null }>(saveBookingSlot);
  const [busy, startTransition] = useTransition();
  const [archiving, setArchiving] = useState<{ kind: "type" | "slot"; id: string; label: string } | null>(null);
  const trackName = new Map(tracks.map((t) => [t.id, t.name]));

  const editingType = typeModal.target === "new" ? null : typeModal.target;
  const slotTarget = slotModal.target;

  return (
    <>
      <TabHead
        title="المواعيد"
        lede="أنواع المواعيد القابلة للحجز ومواعيدها. يحجز المشارك من صفحة «اليوم» في حسابه، ويُرتَّب الكشف بأسبقية الحجز ويوزَّع على المنفّذين بالتناوب."
      />

      {typeModal.notice ? <Messages state={{ notice: typeModal.notice }} /> : null}
      {slotModal.notice ? <Messages state={{ notice: slotModal.notice }} /> : null}

      {types.length === 0 ? <Muted>لا أنواع حجز بعد — عرّف أولها.</Muted> : null}

      <Cards>
        {types.map((t) => {
          const own = slots.filter((s) => s.typeId === t.id);
          return (
            <Card key={t.id} name={t.name} meta={t.visible ? "ظاهر" : "مخفي"}>
              {t.description ? <p style={SUB}>{t.description}</p> : null}
              <Chips>
                <Chip>{MODE_LABEL[t.mode]}</Chip>
                <Chip>{t.quota === null ? "رصيد بلا حد" : `الرصيد ${formatNumber(t.quota)}`}</Chip>
                <Chip>الإغلاق قبل الموعد بـ{counted(t.cutoffHours, HOURS)}</Chip>
                <Chip>{counted(t.executors, EXECUTORS)}</Chip>
                <Chip>{t.reception === "queued" ? "بالترتيب" : "بالأسبقية"}</Chip>
                <Chip>
                  {t.recitalEnabled ? `برصد التسميع · المهلة ${counted(t.recitalEditHours, HOURS)}` : "بلا رصد"}
                </Chip>
                <Chip>
                  {t.rangeEnabled
                    ? t.rangeMax === null
                      ? "بمقدار، بلا حد"
                      : `بمقدار، حدّه ${formatNumber(t.rangeMax)}`
                    : "بلا مقدار"}
                </Chip>
                <Chip>
                  {t.trackIds.length === 0 ? "كل المسارات" : t.trackIds.map((x) => trackName.get(x) ?? "—").join("، ")}
                </Chip>
              </Chips>

              <div>
                {own.length === 0 ? <p style={SUB}>لا مواعيد بعد.</p> : null}
                {own.map((s) => (
                  <div key={s.id} style={ROW}>
                    <span>{slotWhen(s.startsAt, s.duration)}</span>
                    <span style={SUB}><PlaceText place={s.place} /></span>
                    <span style={SUB}>
                      حجز {formatNumber(s.booked)} من {formatNumber(s.capacity)} · {counted(s.executors ?? t.executors, EXECUTORS)}
                    </span>
                    <div style={SPACER}>
                      {canRoster ? (
                        <Link href={`/programs/${programId}/bookings/${s.id}`}>الكشف</Link>
                      ) : null}
                      <Button onClick={() => slotModal.show({ type: t, slot: s })}>تعديل</Button>
                      <Button variant="danger" onClick={() => setArchiving({ kind: "slot", id: s.id, label: formatDateBoth(s.startsAt) })}>
                        أرشفة
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <FormActions>
                <Button variant="primary" onClick={() => slotModal.show({ type: t, slot: null })}>
                  أضِف موعداً
                </Button>
                <Button onClick={() => typeModal.show(t)}>تعديل النوع</Button>
                <Button variant="danger" onClick={() => setArchiving({ kind: "type", id: t.id, label: t.name })}>
                  أرشفة النوع
                </Button>
              </FormActions>
            </Card>
          );
        })}
      </Cards>

      <FormActions>
        <Button variant="primary" onClick={() => typeModal.show("new")}>
          عرّف نوع حجز
        </Button>
      </FormActions>

      <Modal open={archiving !== null} title="أرشفة" onClose={() => setArchiving(null)}>
        {archiving ? (
          <>
            <p>
              {archiving.kind === "type"
                ? `أرشفة نوع «${archiving.label}»: يختفي عن المشاركين والإدارة، ولا يُؤرشف وله مواعيد قادمة فيها حاجزون.`
                : `أرشفة موعد ${archiving.label}: يختفي من المواعيد، ولا يُؤرشف وفيه حاجزون قبل بدئه.`}
            </p>
            <FormActions>
              <Button
                variant="danger"
                pending={busy}
                onClick={() =>
                  startTransition(async () => {
                    const result =
                      archiving.kind === "type"
                        ? await archiveBookingType(archiving.id, programId)
                        : await archiveBookingSlot(archiving.id, programId);
                    reportAction(result);
                    setArchiving(null);
                  })
                }
              >
                أرشِف
              </Button>
              <Button onClick={() => setArchiving(null)}>تراجع</Button>
            </FormActions>
          </>
        ) : null}
      </Modal>

      <Modal open={typeModal.open} title={editingType ? "تعديل نوع الحجز" : "نوع حجز جديد"} onClose={typeModal.close}>
        {typeModal.target !== null ? (
          <ActionForm key={editingType?.id ?? "new"} action={typeModal.formAction} state={typeModal.state}>
            <input type="hidden" name="programId" value={programId} />
            {editingType ? <input type="hidden" name="typeId" value={editingType.id} /> : null}
            <TypeFields type={editingType} state={typeModal.state} tracks={tracks} exams={exams} />
            {typeModal.state.error ? <Messages state={{ error: typeModal.state.error }} /> : null}
            <FormActions>
              <Button type="submit" variant="primary" pending={typeModal.pending} onClick={typeModal.mark}>
                احفظ
              </Button>
              <Button onClick={typeModal.close}>إلغاء</Button>
            </FormActions>
          </ActionForm>
        ) : null}
      </Modal>

      <Modal
        open={slotModal.open}
        title={slotTarget?.slot ? "تعديل الموعد" : `موعد جديد — ${slotTarget?.type.name ?? ""}`}
        onClose={slotModal.close}
      >
        {slotTarget ? (
          <ActionForm key={slotTarget.slot?.id ?? `new-${slotTarget.type.id}`} action={slotModal.formAction} state={slotModal.state}>
            <input type="hidden" name="programId" value={programId} />
            <input type="hidden" name="typeId" value={slotTarget.type.id} />
            {slotTarget.slot ? <input type="hidden" name="slotId" value={slotTarget.slot.id} /> : null}
            <SlotFields slot={slotTarget.slot} state={slotModal.state} />
            {slotModal.state.error ? <Messages state={{ error: slotModal.state.error }} /> : null}
            <FormActions>
              <Button type="submit" variant="primary" pending={slotModal.pending} onClick={slotModal.mark}>
                احفظ
              </Button>
              <Button onClick={slotModal.close}>إلغاء</Button>
            </FormActions>
          </ActionForm>
        ) : null}
      </Modal>
    </>
  );
}
