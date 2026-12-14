"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/shared/form";
import { Modal } from "@/components/shared/modal";
import type { GroupAnswer, GroupNudge as Nudge } from "@/lib/group-link/group-link";
import { useFloatingBar } from "./floating-bar";
import { claimFloating, useFloatingClaimed } from "./floating-claim";
import styles from "./install-invite.module.css";
import own from "./group-nudge.module.css";

async function fetchNudge(): Promise<Nudge | null> {
  const res = await fetch("/api/group-nudge", { cache: "no-store" });
  if (!res.ok) return null;
  const body = (await res.json()) as { nudge?: Nudge | null };
  return body.nudge ?? null;
}

function sendAnswer(participantId: string, answer: GroupAnswer) {
  // تذكيرٌ لا شاشة: تعذّر الإرسال يعيدها في الزيارة التالية، ولا خطأ يُعرض.
  void fetch("/api/group-nudge", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ participantId, answer }),
  }).catch(() => undefined);
}

/**
 * بطاقة المجموعة (adr/0071 · قرارات الراعي ١٤ ديسمبر) — شريطٌ عائم للمشارك الذي لبرنامجه رابط مجموعة
 * ولم يقل «دخلت». «ادخل المجموعة» يمرّ بمسارٍ يرصد الضغطة ثم يفتح الدعوة، فتسأل البطاقة «هل دخلت؟»:
 * «نعم» تُخفيها نهائياً، و«لا» أو «إخفاء» تعيدها بعد ٣ أيام. والحفظ في القاعدة، فيتبعه في كل جهاز.
 *
 * تتأخّر لبطاقة المواعيد، وتتقدّم دعوتَي التثبيت والإشعارات (`floating-claim`). وتُسأل بعد الرسم مرّة.
 */
export function GroupNudge() {
  const [nudge, setNudge] = useState<Nudge | null>(null);
  const [viewing, setViewing] = useState(false);
  const bar = useRef<HTMLElement | null>(null);

  useEffect(() => {
    fetchNudge()
      .then(setNudge)
      .catch(() => setNudge(null));
  }, []);

  const yielded = useFloatingClaimed("group");
  const shown = nudge !== null && !yielded;
  useLayoutEffect(() => {
    claimFloating(shown, "group");
  }, [shown]);
  useEffect(() => () => claimFloating(false, "group"), []);
  useFloatingBar(bar, shown);

  if (!shown || !nudge) return null;

  const join = () => {
    // تبويبٌ جديد: الواتساب يفتح فوقها، ومن عاد وجد السؤال.
    window.open(`/api/group-link/go?p=${encodeURIComponent(nudge.participantId)}`, "_blank", "noopener");
    setViewing(false);
    setNudge({ ...nudge, clicked: true });
  };
  const answer = (value: GroupAnswer) => {
    sendAnswer(nudge.participantId, value);
    setNudge(null);
  };

  return (
    <>
      <aside ref={bar} className={styles.invite} aria-label={`مجموعة ${nudge.name}`}>
        {nudge.imageUrl ? (
          <button type="button" className={own.thumb} onClick={() => setViewing(true)} aria-label="اعرض تصميم الدعوة">
            {/* eslint-disable-next-line @next/next/no-img-element -- صورةٌ يرفعها فريق البرنامج إلى حاويةٍ عامة: لا نطاق صور مضبوط لها */}
            <img src={nudge.imageUrl} alt="" />
          </button>
        ) : (
          <Image className={styles.icon} src="/icons/icon-192.png" alt="" width={44} height={44} />
        )}
        <div className={styles.text}>
          {nudge.clicked ? (
            <>
              <strong>هل دخلت مجموعة {nudge.name}؟</strong>
              <span>أخبرنا لنعرف من بقي. وإن لم يُفتح لك الرابط فافتحه مرة أخرى.</span>
            </>
          ) : (
            <>
              <strong>انضم لمجموعة {nudge.name} في الواتساب</strong>
              <span>فيها التنبيهات والمواعيد وكل جديد.</span>
            </>
          )}
        </div>
        <div className={styles.actions}>
          {nudge.clicked ? (
            <>
              <Button variant="primary" onClick={() => answer("yes")}>
                نعم، دخلت
              </Button>
              <Button onClick={() => answer("no")}>لا، بعدين</Button>
              <Button onClick={join}>افتح الرابط</Button>
            </>
          ) : (
            <>
              <Button variant="primary" onClick={join}>
                ادخل المجموعة
              </Button>
              <Button onClick={() => answer("later")}>إخفاء</Button>
            </>
          )}
        </div>
      </aside>
      {nudge.imageUrl ? (
        <Modal open={viewing} title={`مجموعة ${nudge.name}`} onClose={() => setViewing(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element -- صورةٌ يرفعها فريق البرنامج إلى حاويةٍ عامة */}
          <img className={own.full} src={nudge.imageUrl} alt={`تصميم دعوة مجموعة ${nudge.name}`} />
          <div className={own.fullActions}>
            <Button variant="primary" onClick={join}>
              ادخل المجموعة
            </Button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
