import { expect, test } from "vitest";
import { detectLocale, matchLocale, supportedLocales } from "../../apps/web/src/i18n";

test("matches the best supported locale from browser preferences", () => {
  expect(matchLocale(["fa-IR", "en-US"], ["en", "de"])).toBe("en");
  expect(matchLocale(["de-AT"], ["en", "de"])).toBe("de");
  expect(matchLocale(["fr-FR"], ["en", "de"])).toBeUndefined();
  expect(matchLocale([], ["en"])).toBeUndefined();
});

test("temporarily ships English only and falls back to English for every browser language", () => {
  expect(supportedLocales).toEqual(["en"]);
  expect(detectLocale(["fa-IR"])).toBe("en");
  expect(detectLocale(["fr-FR", "en-GB"])).toBe("en");
  expect(detectLocale([])).toBe("en");
});
