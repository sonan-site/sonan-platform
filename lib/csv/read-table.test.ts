import { describe, expect, it } from "vitest";
import { readTableFile } from "./read-table";

/** القراءة الواحدة للمستوردات الثلاثة — CSV في Node، وExcel تحرسه شاشاتها. */
const csv = (text: string) => readTableFile(new File([text], "ملف.csv", { type: "text/csv" }));

describe("قراءة ملف CSV", () => {
  it("بفاصلة، وBOM، واقتباسٍ في داخله فواصل، والأسطر الفارغة تسقط", async () => {
    expect(await csv('﻿أ,ب\r\n"س، ص, ع",2\r\n,\r\n\r\n')).toEqual([
      ["أ", "ب"],
      ["س، ص, ع", "2"],
    ]);
  });

  it("وبفاصلةٍ عربية", async () => {
    expect(await csv("القسم،الرقم\nالإيمان،1")).toEqual([
      ["القسم", "الرقم"],
      ["الإيمان", "1"],
    ]);
  });
});
