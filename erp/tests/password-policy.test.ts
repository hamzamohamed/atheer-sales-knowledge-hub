import { describe, expect, it } from "vitest";
import { containsEmailName, passwordSchema } from "../src/lib/auth/password-policy";

describe("password policy", () => {
  it("accepts 10+ characters with letters and numbers", () => {
    expect(passwordSchema.safeParse("Dokan2026moon").success).toBe(true);
    expect(passwordSchema.safeParse("مون٢٠٢٦كلمة123").success).toBe(true);
  });
  it("rejects short, letter-only and digit-only passwords", () => {
    expect(passwordSchema.safeParse("Ab12345").success).toBe(false);
    expect(passwordSchema.safeParse("abcdefghijkl").success).toBe(false);
    expect(passwordSchema.safeParse("1234567890123").success).toBe(false);
  });
  it("detects the email name inside the password", () => {
    expect(containsEmailName("Sales2026secure", "sales@atheer.local")).toBe(true);
    expect(containsEmailName("Moon2026secure", "sales@atheer.local")).toBe(false);
    expect(containsEmailName("abc2026secure", "abc@x.com")).toBe(false); // short names are ignored
  });
});
