import { describe, expect, it } from "vitest";
import { isTimestamp, notificationMessage, type MyNotification } from "./notifications";

const base: MyNotification = {
  id: "n1",
  kind: "track_change_decided",
  participantId: "00000000-0000-4000-8000-000000000001",
  programName: "مسابقة سنن",
  trackName: "الأربعون النووية",
  decision: "approved",
  fields: null,
  createdAt: "2026-11-04T10:00:00.123456+00:00",
  unread: true,
};

describe("نصّ الإشعار", () => {
  it("**القبول والرفض** باسم المسار المطلوب، ووجهته رحلته", () => {
    expect(notificationMessage(base)).toEqual({
      text: "قُبل طلب انتقالك إلى مسار «الأربعون النووية»",
      href: "/journey/00000000-0000-4000-8000-000000000001",
    });
    expect(notificationMessage({ ...base, decision: "rejected" }).text).toBe("لم يُقبل طلب انتقالك إلى مسار «الأربعون النووية»");
  });

  it("**نشر النتائج** بلا نتيجةٍ في النص", () => {
    expect(notificationMessage({ ...base, kind: "results_published", decision: null }).text).toBe(
      "نُشرت نتائج مسار «الأربعون النووية» — اطّلع على نتيجتك",
    );
  });

  it("بلا اسم مسارٍ ولا مشاركة: بديلٌ لا يقلب المعنى، وبلا رابط", () => {
    expect(notificationMessage({ ...base, trackName: null, participantId: null })).toEqual({
      text: "قُبل طلب انتقالك إلى المسار المطلوب",
      href: null,
    });
    expect(notificationMessage({ ...base, kind: "results_published", trackName: null }).text).toBe("نُشرت نتائج مسارك — اطّلع على نتيجتك");
  });
});

describe("تعديل الإدارة لبياناته", () => {
  it("**أسماء الحقول بلا قيمها** بترتيب النموذج، ووجهته «حسابي»", () => {
    expect(
      notificationMessage({ ...base, kind: "profile_corrected", participantId: null, fields: "birth_date,first_name,unknown" }),
    ).toEqual({ text: "عدّلت الإدارة بياناتك: الاسم الأول، تاريخ الميلاد", href: "/account" });
    expect(notificationMessage({ ...base, kind: "profile_corrected", fields: null }).text).toBe("عدّلت الإدارة بياناتك");
  });
});

describe("فتح المواعيد للحجز", () => {
  it("**اسم النوع** في النص، ووجهته صفحة مواعيده", () => {
    const m = notificationMessage({ ...base, kind: "bookings_opened", decision: null, fields: "جلسات التسميع" });
    expect(m.text).toBe("جلسات التسميع مفتوحة للحجز — احجز موعدك");
    expect(m.href).toBe(`/journey/${base.participantId}/bookings`);
  });

  it("بلا اسمٍ ولا مشاركة: «المواعيد» وبلا رابط", () => {
    const m = notificationMessage({ ...base, kind: "bookings_opened", participantId: null, fields: null });
    expect(m.text).toBe("المواعيد مفتوحة للحجز — احجز موعدك");
    expect(m.href).toBeNull();
  });
});

describe("إعلان الاختبار التجريبي (adr/0073)", () => {
  it("**اسم الاختبار** في النص، ووجهته رحلته", () => {
    const m = notificationMessage({ ...base, kind: "trial_opened", decision: null, fields: "الاختبار التجريبي" });
    expect(m.text).toBe("الاختبار التجريبي مفتوح — جرّب الاختبار النهائي قبل موعده");
    expect(m.href).toBe(`/journey/${base.participantId}`);
  });
});

describe("تذكير الاختبار التجريبي (adr/0082)", () => {
  it("**النص المعتمد** بموعد الإغلاق بالتقويمين، ووجهته رحلته", () => {
    const m = notificationMessage({ ...base, kind: "trial_reminder", decision: null, fields: "2027-01-21T20:59:59.999+00:00" });
    expect(m.text).toBe(
      "جرّب الاختبار النهائي قبل موعده — أتممت عشرة أيام من خطتك أو أكثر، وصار بإمكانك تجربة الاختبار التجريبي: " +
        "أسئلة مما حفظته، ويختبرك فيها من تختاره على جوالك، ولك ثلاث محاولات. يبقى متاحاً حتى الخميس 13 شعبان 1448هـ (21 يناير).",
    );
    expect(m.href).toBe(`/journey/${base.participantId}`);
  });

  it("بلا موعد إغلاق: النص بلا جملة الموعد", () => {
    const m = notificationMessage({ ...base, kind: "trial_reminder", decision: null, fields: null });
    expect(m.text).toMatch(/ولك ثلاث محاولات\.$/);
  });
});

describe("حدّ الوسم", () => {
  it("يقبل طابع القاعدة بأجزاء الثانية، ويردّ غيره", () => {
    expect(isTimestamp(base.createdAt)).toBe(true);
    expect(isTimestamp("أمس")).toBe(false);
    expect(isTimestamp(null)).toBe(false);
  });
});
