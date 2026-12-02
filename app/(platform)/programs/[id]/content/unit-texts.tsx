"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { reportAction } from "@/components/shared/action-notice";
import { Button, Field, FormActions, Input, Textarea } from "@/components/shared/form";
import { Messages, StepForm } from "@/components/shared/steps";
import { EMPTY_FORM_STATE, type FormState } from "@/lib/auth/form-state";
import { READ_FILE_ERROR, readTableFile } from "@/lib/csv/read-table";
import { formatNumber } from "@/lib/format";
import { unitText, type Material } from "@/lib/programs/material";
import {
  LABEL_HEADER,
  LIMITS,
  UNIT_TEXT_HEADERS,
  labelsReplaced,
  parseUnitTexts,
  type UnitTextsImport,
} from "@/lib/programs/unit-texts-import";
import { setUnitTexts, updateUnitText, writtenLabels } from "./actions";
import styles from "./content.module.css";

const PREVIEW_ROWS = 3;
const clip = (text: string | null, size = 90) =>
  !text ? "—" : [...text].length > size ? `${[...text].slice(0, size).join("")}…` : text;

/**
 * بطاقة «النص الكامل والنسبة» (`adr/0067`): ملفٌّ يُقرأ في المتصفح ولا يُرفع،
 * ومعاينةٌ قبل الكتابة، ثم نداءٌ واحد — كله أو لا شيء.
 */
export function UnitTextsImportCard({ programId, material }: { programId: string; material: Material }) {
  const [parsed, setParsed] = useState<UnitTextsImport | null>(null);
  const [replaced, setReplaced] = useState(0);
  const [reading, setReading] = useState(false);
  // الملف المقروء لحظة الإرسال — لا يُرسَل الملف نفسه، بل صفوفه.
  const ready = useRef<Extract<UnitTextsImport, { ok: true }> | null>(null);

  const [state, action, pending] = useActionState(async (_prev: FormState): Promise<FormState> => {
    const rows = ready.current;
    if (!rows) return { error: "اختر ملفاً سليماً أولاً." };
    const result = await setUnitTexts(programId, rows.rows, rows.setLabel);
    if (!result.error) {
      ready.current = null;
      setParsed(null);
    }
    return result;
  }, EMPTY_FORM_STATE);

  async function read(file: File) {
    ready.current = null;
    setParsed(null);
    setReplaced(0);
    setReading(true);
    try {
      const result = parseUnitTexts(await readTableFile(file), material);
      if (result.ok && result.setLabel) {
        const written = await writtenLabels(programId);
        setReplaced(written ? labelsReplaced(result.rows, new Map(written)) : 0);
      }
      if (result.ok) ready.current = result;
      setParsed(result);
    } catch {
      setParsed({ ok: false, errors: [READ_FILE_ERROR], total: 1 });
    } finally {
      setReading(false);
    }
  }

  return (
    <StepForm title="النص الكامل والنسبة — اختياري" action={action} state={state}>
      <Field
        id="unitTextsFile"
        label="ملف النصوص"
        hint={
          `CSV أو Excel بأعمدة: ${UNIT_TEXT_HEADERS.join(" · ")}، وعمود «${LABEL_HEADER}» اختياري. ` +
          "يُقرأ في متصفحك ولا يُرفع. والملف كله أو لا شيء، والخانة الفارغة تُفرغ حقلها."
        }
        span="full"
      >
        {/* بلا name: الملف لا يُرسل إلى الخادم، والصفوف المقروءة وحدها تُرسل. */}
        <Input
          id="unitTextsFile"
          type="file"
          accept=".xlsx,.csv"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void read(file);
          }}
        />
      </Field>

      {reading ? <p className={styles.formsWhy}>يُقرأ الملف…</p> : null}

      {parsed && !parsed.ok ? (
        <div className={styles.importErrors} role="alert">
          <p>
            رُفض الملف كله، ولم يُكتب شيء — {formatNumber(parsed.total)} {parsed.total === 1 ? "خطأ" : "أخطاء"}
            {parsed.total > parsed.errors.length ? `، أولها ${formatNumber(parsed.errors.length)}:` : ":"}
          </p>
          <ul>
            {parsed.errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {parsed?.ok ? (
        <div className={styles.samples}>
          <p className={styles.samplesTitle}>
            {formatNumber(parsed.rows.length)} وحدة جاهزة:{" "}
            {parsed.sections.map((s) => `${s.name} ${formatNumber(s.count)}`).join(" · ")}
          </p>
          <ul>
            {parsed.rows.slice(0, PREVIEW_ROWS).map((r) => (
              <li key={r.sequence}>
                <b>{unitText(material, r.sequence)}</b>
                {r.label ? ` · ${r.label}` : null}: {clip(r.full_text)}
                {r.attribution ? ` — ${r.attribution}` : null}
              </li>
            ))}
          </ul>
          {parsed.setLabel ? (
            <p className={styles.samplesTitle}>ويُكتب «أول الكلمات» لـ{formatNumber(parsed.rows.length)} وحدة من عموده.</p>
          ) : null}
          {replaced > 0 ? (
            <p className={styles.warn}>سيُستبدل أول الكلمات المكتوب في {formatNumber(replaced)} وحدة.</p>
          ) : null}
        </div>
      ) : null}

      <FormActions>
        <Button type="submit" variant="primary" pending={pending} disabled={!parsed?.ok || reading}>
          اكتب النصوص
        </Button>
      </FormActions>
      <Messages state={state} />
    </StepForm>
  );
}

/** النص الكامل والنسبة لوحدةٍ واحدة من جدول الوحدات — بالدالة نفسها وتدقيقها. */
export function UnitTextEditor({
  programId,
  unitId,
  sequence,
  fullText,
  attribution,
}: {
  programId: string;
  unitId: string;
  sequence: number;
  fullText: string | null;
  attribution: string | null;
}) {
  const [text, setText] = useState(fullText ?? "");
  const [by, setBy] = useState(attribution ?? "");
  const [pending, start] = useTransition();
  const textId = `unit-text-${unitId}`;
  const byId = `unit-by-${unitId}`;

  return (
    <details className={styles.edit}>
      <summary>
        {fullText ? clip(fullText, 40) : "أضف النص"}
        {attribution ? ` — ${attribution}` : null}
      </summary>
      <div className={styles.unitTextForm}>
        <Field id={textId} label={`النص الكامل للوحدة ${formatNumber(sequence)}`} span="full">
          <Textarea
            id={textId}
            rows={5}
            value={text}
            maxLength={LIMITS.fullText}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
        <Field id={byId} label="النسبة" hint="الراوي أو القائل أو المصدر">
          <Input id={byId} value={by} maxLength={LIMITS.attribution} onChange={(e) => setBy(e.target.value)} />
        </Field>
        <FormActions>
          <Button
            pending={pending}
            onClick={() =>
              start(async () => reportAction(await updateUnitText(unitId, programId, text, by)))
            }
          >
            احفظ النص
          </Button>
        </FormActions>
      </div>
    </details>
  );
}
