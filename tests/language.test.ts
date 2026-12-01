import business from "../lib/i18n/business.json";
import test from "node:test";
import assert from "node:assert/strict";
import { browserLanguage, languages } from "../lib/i18n/locale";
import { message } from "../lib/i18n/messages";
import studio from "../lib/i18n/studio.json";
import viewer from "../lib/i18n/viewer.json";
import live from "../lib/i18n/live.json";
import demo from "../lib/i18n/demo.json";
test("negotiates browser language across regions, exclusions and priority order", () => {
  for (const [header, expected] of [
    ["es-MX,ru;q=0.4", "es"],
    ["ja-JP,de-AT;q=0.9", "de"],
    ["pt-PT", "pt"],
    ["fr;q=0,en;q=0.3", "en"],
    ["en;q=0.5,ru;q=0.9", "ru"],
    ["zh-Hans", "en"],
    ["", "ru"],
  ])
    assert.equal(browserLanguage(header), expected);
});
test("all shipped messages have a nonempty translation in every supported language", () => {
  for (const [key, translations] of Object.entries({
    ...business,
    ...studio,
    ...viewer,
    ...live,
    ...demo,
  })) {
    assert.equal(translations.length, languages.length - 1, key);
    for (const text of translations) assert.ok(text?.trim(), key);
  }
  assert.notEqual(message("de", "Недостаточно прав"), "Недостаточно прав");
});
