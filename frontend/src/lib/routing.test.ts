import { describe, expect, it } from "vitest";
import { safeNext } from "./routing";

describe("safeNext (post-login redirect)", () => {
  it("keeps paths on this site", () => {
    expect(safeNext("/o/cortix/dashboard")).toBe("/o/cortix/dashboard");
    expect(safeNext("/o/cortix/products?tab=matches#x")).toBe("/o/cortix/products?tab=matches#x");
  });

  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r//evil.example",
    "\\/evil.example",
    "javascript:alert(1)",
    "/login?next=/x",
    "/signup",
    "",
    null,
    undefined,
    `/${"a".repeat(3000)}`,
  ])("refuses %j", (bad) => {
    expect(safeNext(bad as string | null | undefined)).toBeNull();
  });
});
