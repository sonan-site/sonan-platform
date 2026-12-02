import { splitPlace } from "@/lib/bookings/place";

/**
 * مكان الموعد، ورابطه قابلٌ للمس يُفتح في نافذة جديدة.
 * `linked={false}` داخل رابطٍ آخر (لا يُتداخل رابطان): يُعرض عنوان الرابط نصاً.
 */
export function PlaceText({ place, linked = true }: { place: string; linked?: boolean }) {
  return (
    <>
      {splitPlace(place).map((p, i) =>
        p.kind === "text" ? (
          p.text
        ) : linked ? (
          <a key={i} href={p.href} target="_blank" rel="noopener noreferrer">
            <bdi>{p.label}</bdi>
          </a>
        ) : (
          <bdi key={i}>{p.label}</bdi>
        ),
      )}
    </>
  );
}
