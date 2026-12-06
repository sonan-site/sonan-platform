import { useEffect, type RefObject } from "react";

/**
 * الشريط العائم أسفل الشاشة (`adr/0063` · `adr/0064` · `adr/0068`) يعوم فوق المحتوى فلا يدفعه، ولا يحجبه
 * كذلك: ارتفاعه في `--install-bar` فيرتفع فوقه كل لاصقٍ في الأسفل (زرّ اليوم · التنبيه)، ويُفسَح بقدره آخر
 * الصفحة ليُبلَغ ما تحته.
 *
 * **مالكٌ واحد للمساحة:** قد يتعاقب شريطان (بطاقة المواعيد تحلّ محلّ دعوة التثبيت)، فاختفاء أحدهما
 * لا يُزيل مساحة الآخر — تُحسب من آخر شريطٍ ظاهر، وتُزال باختفاء آخرها (المراجعة م١).
 */
const shownBars: HTMLElement[] = [];
let watch: ResizeObserver | null = null;

function sync() {
  const root = document.documentElement;
  const node = shownBars.at(-1);
  watch?.disconnect();
  if (!node) {
    root.style.removeProperty("--install-bar");
    document.body.style.removeProperty("padding-block-end");
    return;
  }
  const measure = () =>
    root.style.setProperty("--install-bar", `calc(${Math.ceil(node.getBoundingClientRect().height)}px + var(--space-2))`);
  measure();
  watch ??= new ResizeObserver(() => {
    const top = shownBars.at(-1);
    if (top) root.style.setProperty("--install-bar", `calc(${Math.ceil(top.getBoundingClientRect().height)}px + var(--space-2))`);
  });
  watch.observe(node);
  document.body.style.setProperty("padding-block-end", "var(--install-bar)");
}

export function useFloatingBar(bar: RefObject<HTMLElement | null>, shown: boolean) {
  useEffect(() => {
    const node = bar.current;
    if (!shown || !node) return;
    shownBars.push(node);
    sync();
    return () => {
      const at = shownBars.indexOf(node);
      if (at !== -1) shownBars.splice(at, 1);
      sync();
    };
  }, [bar, shown]);
}
