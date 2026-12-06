import { useSyncExternalStore } from "react";

/**
 * شريطٌ عائمٌ واحد في المرة (adr/0068 · قرار الراعي ٦ ديسمبر): بطاقة المواعيد المفتوحة تتقدّم، فإذا
 * ظهرت تأخّرت دعوتا التثبيت والإشعارات إلى زيارةٍ لاحقة — لا تُؤجَّل، تُخفى ما دامت البطاقة ظاهرة.
 */
let claimed = false;
const listeners = new Set<() => void>();

export function claimFloating(on: boolean) {
  if (claimed === on) return;
  claimed = on;
  for (const l of listeners) l();
}

export function useFloatingClaimed(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => claimed,
    () => false,
  );
}
