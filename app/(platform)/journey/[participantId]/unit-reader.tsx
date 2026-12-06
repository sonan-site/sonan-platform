"use client";

import { ChevronLeft, ChevronRight, Eye, EyeOff } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useStoredState } from "@/components/shared/use-stored-state";
import { formatNumber } from "@/lib/format";
import {
  missingWindow,
  readerSequences,
  readerTitle,
  UNIT_WINDOW,
  type ReaderPart,
  type UnitTextPayload,
} from "@/lib/participants/unit-reader";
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
 * - **ظاهر:** مفتوحٌ، ونافذته الأولى جاءت مع الصفحة — وإلا جُلبت عند ظهوره.
 * - **عند الطلب:** زرٌّ بعدد الوحدات، والجلب عند الضغط.
 *
 * والنطاق الطويل يُجلب نافذةً نافذة حين يقترب الموضع من آخر المجلوب (`missingWindow`).
 */
export function UnitReader({
  participantId,
  label,
  parts,
  mode,
  initial = [],
  preloaded = false,
}: {
  participantId: string;
  /** اسم الحقل — لعنوان المنطقة عند قارئ الشاشة. */
  label: string;
  parts: ReaderPart[];
  mode: "shown" | "on_demand";
  /** ما جاء مع الصفحة. */
  initial?: UnitTextPayload[];
  /** جلبُ الصفحة لنافذة «ظاهر» الأولى نجح — فما لم يرجع منها وحدةٌ بلا نص. */
  preloaded?: boolean;
}) {
  const material = useContext(MaterialContext);
  const [sequences] = useState(() => readerSequences(parts));
  const [open, setOpen] = useState(mode === "shown");
  const [index, setIndex] = useState(0);
  // المجلوب، وما طُلب فلم يرجع (وحدةٌ محذوفة) بلا نص — فلا يُعاد طلبه.
  const [texts, setTexts] = useState<ReadonlyMap<number, UnitTextPayload>>(() => {
    const seed = new Map(initial.map((u) => [u.sequence, u]));
    if (mode === "shown" && preloaded) {
      for (const s of sequences.slice(0, UNIT_WINDOW)) if (!seed.has(s)) seed.set(s, blank(s));
    }
    return seed;
  });
  // للجلب وحده: ما جُلب، وجلبٌ جارٍ، والموضع الأخير — فتنقّلٌ أثناء الجلب يُجلب بعده.
  const have = useRef<Set<number>>(new Set(texts.keys()));
  const inflight = useRef(false);
  const at = useRef(0);
  const [error, setError] = useState<string | null>(null);
  // المشارك يخفي النص ليكرّر من حفظه، ويتذكّره جهازه لهذا الحقل حتى يعيده — قرارُه لا إعداد المشرف.
  const [hiddenValue, setHiddenValue] = useStoredState<"0" | "1">(`sonan.unitText.hidden.${participantId}.${label}`, "0");
  const hidden = hiddenValue === "1";

  const ensure = useCallback(async () => {
    if (inflight.current) return;
    inflight.current = true;
    try {
      for (;;) {
        // الموضع يُقرأ في كل دورة: تنقّلٌ أثناء الجلب إلى ما لم يُجلب يُجلب بعده.
        const missing = missingWindow(sequences, at.current, have.current);
        if (missing.length === 0) return;
        let result: Awaited<ReturnType<typeof loadUnitTexts>>;
        try {
          result = await loadUnitTexts(participantId, missing);
        } catch {
          result = { error: "تعذّر الاتصال — تحقّق من الشبكة وأعد." };
        }
        if (result.error || !result.units) {
          setError(result.error ?? "تعذّر جلب النصوص.");
          return;
        }
        setError(null);
        const got = result.units;
        for (const s of missing) have.current.add(s);
        setTexts((prev) => {
          const next = new Map(prev);
          for (const s of missing) if (!next.has(s)) next.set(s, blank(s));
          for (const u of got) next.set(u.sequence, u);
          return next;
        });
      }
    } finally {
      inflight.current = false;
    }
  }, [participantId, sequences]);

  // يُجلب ما ينقص حين يظهر العارض: «عند الطلب» بعد الضغط، و«ظاهر» تعذّر جلبُ صفحته.
  useEffect(() => {
    if (open) void ensure();
  }, [open, ensure]);

  // النص الطويل يُطوى على الجوال (أسطرٌ ثلاثة بالـCSS) فلا يدفع حلقة العدّ تحت الشريط السفلي.
  // والزرّ لا يظهر إلا إذا طُوي فعلاً، ويُطوى من جديد بالانتقال إلى وحدةٍ أخرى.
  const textId = useId();
  const textRef = useRef<HTMLParagraphElement>(null);
  const [expandedSeq, setExpandedSeq] = useState<number | null>(null);
  const [clamped, setClamped] = useState(false);
  const currentSeq = sequences[index];
  const currentText = currentSeq === undefined ? null : (texts.get(currentSeq)?.fullText ?? null);
  const expanded = expandedSeq !== null && expandedSeq === currentSeq;

  useEffect(() => {
    const el = textRef.current;
    if (!el || expanded || hidden) return;
    const measure = () => setClamped(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open, currentSeq, currentText, expanded, hidden]);

  if (!material || sequences.length === 0) return null;
  const total = sequences.length;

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
          setHiddenValue("0");
          setOpen(true);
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
      <div className={styles.readerHead}>
        <p className={styles.readerWhere}>
          <span>{readerTitle(material, seq)}</span>
          {total > 1 ? (
            <span aria-live="polite">
              {formatNumber(index + 1)} من {formatNumber(total)}
            </span>
          ) : null}
        </p>
        <button type="button" className={styles.readerHide} onClick={() => setHiddenValue(hidden ? "0" : "1")}>
          {hidden ? <Eye size={16} aria-hidden /> : <EyeOff size={16} aria-hidden />}
          {hidden ? "اعرض النص" : "أخفِ النص"}
        </button>
      </div>

      {hidden ? null : waiting && error ? (
        <p role="alert" className={styles.readerError}>
          {error}{" "}
          <button type="button" className={styles.readerStep} onClick={() => void ensure()}>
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
        <>
          <p
            ref={textRef}
            id={textId}
            className={`${styles.readerText} ${expanded ? "" : styles.readerFolded}`}
            lang="ar"
          >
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
          {expanded || clamped ? (
            <button
              type="button"
              className={styles.readerMore}
              aria-expanded={expanded}
              aria-controls={textId}
              onClick={() => setExpandedSeq(expanded ? null : seq)}
            >
              {expanded ? "اطوِ النص" : "اقرأ كاملاً"}
            </button>
          ) : null}
        </>
      ) : (
        <p className={styles.readerNone}>
          {unit?.opening ? <span className={styles.readerOpening}>{unit.opening}</span> : null}
          لا نص لهذه الوحدة
        </p>
      )}
      {!hidden && unit?.attribution ? <p className={styles.readerBy}>— {unit.attribution}</p> : null}

      {total > 1 ? (
        <div className={styles.readerNav}>
          <button
            type="button"
            className={styles.readerStep}
            // aria-disabled لا disabled: الزرّ المعطَّل يُسقط التركيز فتتوقّف الأسهم عند الطرف.
            aria-disabled={index === 0}
            title={index === 0 ? "هذه أول وحدة في النطاق" : undefined}
            onClick={() => go(index - 1)}
          >
            <ChevronRight size={18} aria-hidden /> السابق
          </button>
          <button
            type="button"
            className={styles.readerStep}
            aria-disabled={index === total - 1}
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

/**
 * يومٌ قادم في «الخطة» يُطوى ويُفتح — وما فيه (ومنه العارض) لا يُبنى حتى يُفتح، فالأيام
 * المطويّة لا تجلب شيئاً. وعارض «ظاهر» يجلب نصوصه بفتح اليوم نفسه.
 */
export function LazyDay({ className, summary, children }: { className?: string; summary: ReactNode; children: ReactNode }) {
  const [opened, setOpened] = useState(false);
  return (
    <details className={className} onToggle={(e) => setOpened(e.currentTarget.open)}>
      {summary}
      {opened ? children : null}
    </details>
  );
}
