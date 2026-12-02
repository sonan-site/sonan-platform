/**
 * مكان الموعد نصٌّ حرّ قد يحمل رابطاً (موقعٌ على الخرائط أو رابط اجتماع).
 * يُقسَّم إلى نصٍّ وروابط ليُعرض الرابط قابلاً للمس. والمقبول http/https وحدهما.
 */
export type PlacePart = { kind: "text"; text: string } | { kind: "link"; href: string; label: string };

const URL_RE = /https?:\/\/[^\s<>"']+/gi;
/** علامات ترقيمٍ تلتصق بآخر الرابط في الكتابة ولا تنتمي إليه. */
const TRAILING = /[.,،؛;:!?؟)\]}»"']+$/;
const MAPS = /^https?:\/\/((www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)/i;

export const placeLinkLabel = (href: string): string => (MAPS.test(href) ? "الموقع على الخريطة" : href);

export function splitPlace(place: string): PlacePart[] {
  const parts: PlacePart[] = [];
  let last = 0;
  for (const m of place.matchAll(URL_RE)) {
    const raw = m[0];
    const href = raw.replace(TRAILING, "");
    const start = m.index ?? 0;
    if (start > last) parts.push({ kind: "text", text: place.slice(last, start) });
    parts.push({ kind: "link", href, label: placeLinkLabel(href) });
    last = start + href.length;
  }
  if (last < place.length) parts.push({ kind: "text", text: place.slice(last) });
  return parts;
}
