import { useSyncExternalStore } from "react";

/**
 * شريطٌ عائمٌ واحد في المرة (adr/0068 · قرار الراعي ٦ ديسمبر · adr/0071).
 *
 * **بالأسبقية:** بطاقة المواعيد (`booking`) ثم بطاقة المجموعة (`group`) ثم دعوتا التثبيت والإشعارات.
 * كلُّ بطاقةٍ تحجز الشريط ما دامت ظاهرة، وتتأخّر لمن فوقها: فالمجموعة تُخفى ما ظهرت المواعيد، والدعوتان
 * تُخفيان ما ظهرت أيٌّ منهما — لا تُؤجَّل، تعود بعدها.
 */
export type FloatingOwner = "booking" | "group";
const RANK: Record<FloatingOwner, number> = { booking: 0, group: 1 };

const claimed = new Set<FloatingOwner>();
const listeners = new Set<() => void>();
let version = 0;

export function claimFloating(on: boolean, owner: FloatingOwner = "booking") {
  if (claimed.has(owner) === on) return;
  if (on) claimed.add(owner);
  else claimed.delete(owner);
  version += 1;
  for (const l of listeners) l();
}

/** أحُجز الشريط لمن هو أسبق من `owner`؟ وبلا `owner` (الدعوتان): أحجزه أحدٌ؟ */
function yieldsTo(owner?: FloatingOwner): boolean {
  if (!owner) return claimed.size > 0;
  for (const o of claimed) if (RANK[o] < RANK[owner]) return true;
  return false;
}

export function useFloatingClaimed(owner?: FloatingOwner): boolean {
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
    () => 0,
  );
  return yieldsTo(owner);
}
