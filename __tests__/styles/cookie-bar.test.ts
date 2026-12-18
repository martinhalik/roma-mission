import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// KRM Hub's cookie bar stands over everything at the bottom of a phone, Stripe's Pay button included
// (found 9 December 2026). While a modal window is open it waits.
describe("globals.css — the cookie bar waits behind a modal window", () => {
  it("hides #krm-consent while anything on the page is aria-modal", () => {
    const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");
    expect(css).toMatch(/body:has\(\[aria-modal="true"\]\) #krm-consent \{\s*display: none !important;\s*\}/);
  });
});
