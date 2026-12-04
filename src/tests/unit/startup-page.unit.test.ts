import { isInAppPath, toStartupPath } from "@/services/startup-page";
import { describe, expect, it } from "vitest";

describe("startup page", () => {
  it("keeps in-app paths", () => {
    expect(toStartupPath("/budget")).toBe("/budget");
    expect(toStartupPath("/accounts/12")).toBe("/accounts/12");
  });

  it("maps BudgieMac page names", () => {
    expect(toStartupPath("budget")).toBe("/budget");
    expect(toStartupPath("accounts")).toBe("/");
    expect(toStartupPath("scheduled")).toBe("/scheduled");
  });

  it("maps a BudgieMac account only when the account is known", () => {
    const ids = new Map([["abc", 7]]);
    expect(toStartupPath("account:abc", (id) => ids.get(id))).toBe(
      "/accounts/7",
    );
    expect(toStartupPath("account:zzz", (id) => ids.get(id))).toBeUndefined();
    // Without a lookup (app start), never handed to the router.
    expect(toStartupPath("account:abc")).toBeUndefined();
  });

  it("rejects anything the router would treat as external", () => {
    for (const value of [
      "https://example.com",
      "//example.com",
      "/\\example.com",
      "javascript:alert(1)",
      "mailto:x@example.com",
      "budget-x",
      "",
      undefined,
      42,
    ]) {
      expect(toStartupPath(value), String(value)).toBeUndefined();
      expect(isInAppPath(value)).toBe(false);
    }
  });
});
