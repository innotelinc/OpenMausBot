// @vitest-environment happy-dom
// The install's English-only switch, pinned so CI says which build it is: turning it off is a product decision and has to
// arrive with the language-preference tests rewritten beside it, not slip through unnoticed in a merge.
import { describe, expect, it } from "vitest";
import { ENGLISH_ONLY } from "./english-only";
import { pageLanguage, startupLocaleTag } from "./language-preference";

describe("english only", () => {
  it("is on", () => {
    expect(ENGLISH_ONLY).toBe(true);
  });

  it("answers English for a page, whatever was saved or asked for", () => {
    expect(pageLanguage(null, undefined)).toBe("en");
    expect(pageLanguage("pt-br", "de")).toBe("en");
    expect(startupLocaleTag("de-DE")).toBe("en");
  });
});
