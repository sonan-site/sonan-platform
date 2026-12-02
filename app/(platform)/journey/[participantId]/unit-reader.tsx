"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { createContext, useContext, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { formatNumber } from "@/lib/format";
import { missingWindow, readerSequences, readerTitle, type ReaderPart, type UnitTextPayload } from "@/lib/participants/unit-reader";
import { countPhrase, splitVerses, type Material } from "@/lib/programs/material";
import { loadUnitTexts } from "../actions";
import styles from "./journey.module.css";

const blank = (sequence: number): UnitTextPayload => ({ sequence, opening: null, fullText: null, attribution: null });

/** المادة مرةً للصفحة — «الخطة» تحمل عارضاً لكل يومٍ قادم، فلا تتكرّر المادة في كلٍّ منها. */
const MaterialContext = createContext<Material | null>(null);

export function UnitMaterial({ material, children }: { material: Material; children: ReactNode }) {
  return <MaterialContext.Provider value={material}>{children}</MaterialContext.Provider>;
}

/**
 * عارض نصوص الوحدات (`adr/0067`): وحدةٌ واحدة في المرة بتنقّل — رقمها وموضعها، ثم نصها
 * الكامل بخط النسخ وآياته بخط المصحف، ثم نسبتها.
 *
 * - **ظاهر:** مفتوحٌ، ونافذته الأولى جاءت مع الصفحة.
 * - **عند الطلب:** زرٌّ بعدد الوحدات، والجلب عند الضغط.
 *
 * والنطاق الطويل يُجلب نافذةً نافذة عند بلوغها (`UNIT_WINDOW`) — لا كله.
 */
export function UnitReader({
  participantId,
  label,
  parts,
  mode,
  initial = [],
}: {
  participantId: string;
  /** اسم الحقل — لعنوان المنطقة عند قارئ الشاشة. */
  label: string;
  parts: ReaderPart[];
  mode: "shown" | "on_demand";
  /** ما جاء مع الصفحة. */
  initial?: UnitTextPayload[];
}) {
  const material = useContext(MaterialContext);
  const [sequences] = useState(() => readerSequences(parts));
  const [open, setOpen] = useState(mode === "shown");
  const [index, setIndex] = useState(0);
  // المجلوب، وما طُلب فلم يرجع (وحدةٌ محذوفة) بلا نص — فلا يُعاد طلبه. و«ظاهر» طُلبت
  // نافذته الأولى مع الصفحة.
  const [texts, setTexts] = useState<ReadonlyMap<number, UnitTextPayload>>(() => {
    const seed = new Map(initial.map((u) => [u.sequence, u]));
    if (mode === "shown") for (const s of missingWindow(sequences, 0, new Set(seed.keys()))) seed.set(s, blank(s));
    return seed;
  });
  // للمعالجات وحدها: ما جُلب، وجلبٌ جارٍ، والموضع الأخير — فتنقّلٌ أثناء الجلب يُجلب بعده.
  const have = useRef<Set<number>>(new Set(texts.keys()));
  const inflight = useRef(false);
  const at = useRef(0);
  const [error, setError] = useState<string | null>(null);

  if (!material || sequences.length === 0) return null;
  const total = sequences.length;

  async function ensure(): Promise<void> {
    const missing = missingWindow(sequences, at.current, have.current);
    if (missing.length === 0 || inflight.current) return;
    inflight.current = true;
    setError(null);
    let result: Awaited<ReturnType<typeof loadUnitTexts>>;
    try {
      result = await loadUnitTexts(participantId, missing);
    } catch {
      result = { error: "تعذّر الاتصال — تحقّق من الشبكة وأعد." };
    } finally {
      inflight.current = false;
    }
    if (result.error || !result.units) {
      setError(result.error ?? "تعذّر جلب النصوص.");
      return;
    }
    const got = result.units;
    for (const s of missing) have.current.add(s);
    setTexts((prev) => {
      const next = new Map(prev);
      for (const s of missing) if (!next.has(s)) next.set(s, blank(s));
      for (const u of got) next.set(u.sequence, u);
      return next;
    });
    // تنقّل أثناء الجلب إلى ما لم يُجلب: يُجلب الآن.
    return ensure();
  }

  const go = (to: number) => {
    if (to < 0 || to >= total) return;
    at.current = to;
    setIndex(to);
    void ensure();
  };

  // ← التالي و→ السابق (اتجاه القراءة). والخطوات بـ↑/↓ في الشاشة كما هي.
  const onKey = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(index + 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      go(index - 1);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        className={styles.readerOpen}
        onClick={() => {
          setOpen(true);
          void ensure();
        }}
      >
        اعرض النصوص ({countPhrase(material, total)})
      </button>
    );
  }

  const seq = sequences[index]!;
  const unit = texts.get(seq);
  const waiting = !unit;

  return (
    <section className={styles.reader} aria-label={`نصوص ${label}`} onKeyDown={onKey}>
      <p className={styles.readerHead}>
        <span>{readerTitle(material, seq)}</span>
        {total > 1 ? (
          <span aria-live="polite">
            {formatNumber(index + 1)} من {formatNumber(total)}
          </span>
        ) : null}
      </p>

      {waiting && error ? (
        <p role="alert" className={styles.readerError}>
          {error}{" "}
          <button type="button" className={styles.readerRetry} onClick={() => void ensure()}>
            أعد المحاولة
          </button>
        </p>
      ) : waiting ? (
        <div className={styles.readerSkeleton} aria-busy="true" aria-label="يُجلب النص">
          <span />
          <span />
          <span />
        </div>
      ) : unit?.fullText ? (
        <p className={styles.readerText} lang="ar">
          {splitVerses(unit.fullText).map((part, i) =>
            part.verse ? (
              <span key={i} className={styles.verse}>
                {part.text}
              </span>
            ) : (
              part.text
            ),
          )}
        </p>
      ) : (
        <p className={styles.readerNone}>
          {unit?.opening ? <span className={styles.readerOpening}>{unit.opening}</span> : null}
          لا نص لهذه الوحدة
        </p>
      )}
      {unit?.attribution ? <p className={styles.readerBy}>— {unit.attribution}</p> : null}

      {total > 1 ? (
        <div className={styles.readerNav}>
          <button
            type="button"
            className={styles.readerStep}
            disabled={index === 0}
            title={index === 0 ? "هذه أول وحدة في النطاق" : undefined}
            onClick={() => go(index - 1)}
          >
            <ChevronRight size={18} aria-hidden /> السابق
          </button>
          <button
            type="button"
            className={styles.readerStep}
            disabled={index === total - 1}
            title={index === total - 1 ? "هذه آخر وحدة في النطاق" : undefined}
            onClick={() => go(index + 1)}
          >
            التالي <ChevronLeft size={18} aria-hidden />
          </button>
        </div>
      ) : null}
    </section>
  );
}
