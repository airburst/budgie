import {
  isInAppPath,
  toPortableStartupPage,
  toStartupPath,
} from "@/services/startup-page";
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

  describe("export form", () => {
    const publicIds = new Map([[7, "acc-7"]]);
    const portable = (value: unknown) =>
      toPortableStartupPage(value, (id) => publicIds.get(id));

    it("names an account by its public id", () => {
      expect(portable("/accounts/7")).toBe("account:acc-7");
      expect(portable("/accounts/8")).toBeUndefined();
    });

    it("uses BudgieMac page names where there is one", () => {
      expect(portable("/budget")).toBe("budget");
      expect(portable("/")).toBe("accounts");
      expect(portable("/settings")).toBe("/settings");
    });

    it("drops values that are not in-app paths", () => {
      expect(portable("account:acc-7")).toBeUndefined();
      expect(portable("https://example.com")).toBeUndefined();
      expect(portable(undefined)).toBeUndefined();
    });

    it("round-trips through import", () => {
      const localIds = new Map([["acc-7", 3]]);
      for (const [stored, expected] of [
        ["/accounts/7", "/accounts/3"],
        ["/budget", "/budget"],
        ["/", "/"],
      ]) {
        expect(
          toStartupPath(portable(stored), (id) => localIds.get(id)),
          stored,
        ).toBe(expected);
      }
    });
  });
});
