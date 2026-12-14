import { describe, expect, it } from "vitest";
import { groupAnswerSchema, groupImagePath, groupImageUrl, groupLinkSchema, isGroupImagePath, isGroupLink } from "./group-link";

const PROGRAM = "11111111-2222-4333-8444-555555555555";
const LINK = "https://chat.whatsapp.com/DNaxh0enrCELXBS2quwRGU";

describe("رابط مجموعة البرنامج (adr/0071)", () => {
  it("**رابط الدعوة وحده**: لا مسار آخر ولا معامِلات ولا http", () => {
    expect(isGroupLink(LINK)).toBe(true);
    expect(isGroupLink("http://chat.whatsapp.com/DNaxh0enrCELXBS2quwRGU")).toBe(false);
    expect(isGroupLink(`${LINK}?x=1`)).toBe(false);
    expect(isGroupLink("https://chat.whatsapp.com.evil.test/DNaxh0enrCELXBS2quwRGU")).toBe(false);
    expect(isGroupLink("https://wa.me/966500000000")).toBe(false);
  });

  it("الرابط الفارغ يفرّغ بلا اسم؛ وغيره يلزمه اسم", () => {
    expect(groupLinkSchema.safeParse({ programId: PROGRAM, link: "", name: "", imagePath: "" }).success).toBe(true);
    const noName = groupLinkSchema.safeParse({ programId: PROGRAM, link: LINK, name: " ", imagePath: "" });
    expect(noName.success).toBe(false);
    expect(groupLinkSchema.safeParse({ programId: PROGRAM, link: ` ${LINK} `, name: "المسابقة", imagePath: "" }).success).toBe(true);
    expect(groupLinkSchema.safeParse({ programId: PROGRAM, link: "رابط", name: "المسابقة", imagePath: "" }).success).toBe(false);
  });

  it("مسار الصورة في مجلد البرنامج نفسه وحده", () => {
    const path = groupImagePath(PROGRAM, "AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE");
    expect(path).toBe(`${PROGRAM}/group/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.jpg`);
    expect(isGroupImagePath(path, PROGRAM)).toBe(true);
    expect(isGroupImagePath(path, "99999999-2222-4333-8444-555555555555")).toBe(false);
    expect(groupLinkSchema.safeParse({ programId: PROGRAM, link: LINK, name: "م", imagePath: "../x.jpg" }).success).toBe(false);
    expect(groupImageUrl("https://x.supabase.co/", path)).toBe(
      `https://x.supabase.co/storage/v1/object/public/program-media/${path}`,
    );
  });

  it("الجواب ثلاثة لا غير", () => {
    for (const answer of ["yes", "no", "later"]) {
      expect(groupAnswerSchema.safeParse({ participantId: PROGRAM, answer }).success).toBe(true);
    }
    expect(groupAnswerSchema.safeParse({ participantId: PROGRAM, answer: "maybe" }).success).toBe(false);
  });
});
