import { describe, expect, it } from "vitest";
import { firstDifference, tokens } from "./guard-types.ts";

const same = (a: string, b: string) => firstDifference(tokens(a), tokens(b)) === -1;

describe("guard-types: المقابلة على الرموز لا على التنسيق", () => {
  it("سطرٌ واحد وأسطرٌ متعددة سواء", () => {
    const multi = `export type Json =
  | string
  | number
  | { [key: string]: Json | undefined }
  | Json[]`;
    const single = "export type Json = string | number | { [key: string]: Json | undefined } | Json[]";
    expect(same(multi, single)).toBe(true);
  });

  it("الفاصلة والفاصلة المنقوطة والتعليق لا تُعدّ", () => {
    const a = `type T = { fn_a: { Args: never; Returns: number } } // تعليق`;
    const b = `type T = {
  fn_a: {
    Args: never,
    Returns: number,
  },
}`;
    expect(same(a, b)).toBe(true);
  });

  it("المفتاح المنصوص والمجرّد سواء، وعلامة التنصيص المفردة والمزدوجة سواء", () => {
    expect(same(`type D = { "public": { a?: 'x' } }`, `type D = { public: { "a"?: "x" } }`)).toBe(true);
    expect(same(`type D = { "my-key": 1 }`, `type D = { my_key: 1 }`)).toBe(false);
  });

  it("القوسان حول رمزٍ واحد لا يُعدّان، وحول أكثر يُعدّان", () => {
    expect(same("type T = { options: (string)[] | null }", "type T = { options: string[] | null }")).toBe(true);
    expect(same("type T = (A | B)[]", "type T = A | B[]")).toBe(false);
  });

  it("صياغتا الأداة القديمة والحديثة للمخطط نفسه سواء", () => {
    const fresh = `type D = {
  t: { Row: { v: NonNullable<Json>; w: Json | null }; ComputedFields: never; Insert: { v: NonNullable<Json> } }
  fn_a: { Args: Record<PropertyKey, never>; Returns: number }
}`;
    const old = `type D = {
  t: { Row: { v: Json; w: Json | null }; Insert: { v: Json } }
  fn_a: { Args: never; Returns: number }
}`;
    expect(same(fresh, old)).toBe(true);
    expect(same("type F = { fn_a: { Args: Record<PropertyKey, never> } }", "type F = { fn_a: { Args: { p: string } } }")).toBe(false);
  });

  it("الحقل المحسوب في Row وComputedFields يُسقطان، والدالة في Functions تبقى", () => {
    const fresh = `type D = {
  profiles: { Row: { id: string; fn_ok: boolean | null; user_id: string }; ComputedFields: "fn_ok"; Insert: { id?: string } }
  Functions: { fn_ok: { Args: { p: string }; Returns: boolean } }
}`;
    const old = `type D = {
  profiles: { Row: { id: string; user_id: string }; Insert: { id?: string } }
  Functions: { fn_ok: { Args: { p: string }; Returns: boolean } }
}`;
    expect(same(fresh, old)).toBe(true);
    expect(same(fresh, old.replace("Returns: boolean", "Returns: number"))).toBe(false);
  });

  it("معامل الدالة المحسوبة: Omit<Row, ComputedFields> وRow سواء", () => {
    const fresh = `type F = { fn_ok: { Args: { p: Omit<Database["public"]["Tables"]["profiles"]["Row"], Database["public"]["Tables"]["profiles"]["ComputedFields"]> } } }`;
    const old = `type F = { fn_ok: { Args: { p: Database["public"]["Tables"]["profiles"]["Row"] } } }`;
    expect(same(fresh, old)).toBe(true);
  });

  it("ترويسة __InternalSupabase والنصّ المساعد بعد DatabaseWithoutInternals تُسقطان", () => {
    const withHeader = `export type Database = {
  __InternalSupabase: { PostgrestVersion: "14.17" }
  public: { Tables: {} }
}
type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">
export type Tables<T> = T`;
    const without = `export type Database = { public: { Tables: {} } }
type DatabaseWithoutInternals = Database
export type Other = 1`;
    expect(same(withHeader, without)).toBe(true);
  });

  it("فرق المخطط يُكشف: عمودٌ زائد، ونوعٌ مختلف", () => {
    const base = "type R = { Row: { id: string; label: string | null } }";
    expect(same(base, "type R = { Row: { id: string; label: string | null; extra: number } }")).toBe(false);
    expect(same(base, "type R = { Row: { id: string; label: string } }")).toBe(false);
  });
});
