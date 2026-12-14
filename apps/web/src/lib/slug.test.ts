import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { isHandle, normalizeHandle, toHandle } from "./slug.ts";

describe("isHandle", () => {
  test("accepts words in any script joined by single hyphens", () => {
    for (const handle of [
      "classic-deck-8",
      "لوح-البرق",
      "عجلات-الشارع-54",
      "स्केटबोर्ड-डेक",
      "สเก็ตบอร์ด",
      "滑板-8",
      "доска-для-скейта",
      "น้ำดื่ม",
      "می\u200cخواهم",
      "ශ්\u200dරී-ලංකා",
    ]) {
      assert.ok(isHandle(handle), handle);
    }
  });

  test("refuses uppercase, spaces, punctuation and stray hyphens", () => {
    for (const handle of [
      "",
      "Deck",
      "Доска",
      "لوح البرق",
      "لوح--البرق",
      "-لوح",
      "لوح-",
      "a/b",
      "a%20b",
      "deck?",
      "\u093fडेक",
      "8\u20e3",
      "می\u200c",
      "\u200cمی",
      "می\u200c-خواهم",
      "cafe\u0301",
    ]) {
      assert.ok(!isHandle(handle), JSON.stringify(handle));
    }
  });
});

describe("normalizeHandle", () => {
  test("lowercases Latin letters and leaves caseless scripts alone", () => {
    assert.equal(normalizeHandle("Street-Truck", "en"), "street-truck");
    assert.equal(normalizeHandle("لوح-البرق", "ar"), "لوح-البرق");
    assert.equal(normalizeHandle("Доска", "en"), "доска");
  });

  test("lowercases by the locale's rules", () => {
    assert.equal(normalizeHandle("IŞIK", "tr"), "ışık");
    assert.equal(normalizeHandle("IŞIK", "en"), "işik");
  });

  test("composes a letter typed as a base and a combining mark", () => {
    assert.equal(normalizeHandle("cafe\u0301", "en"), "caf\u00e9");
  });

  test("folds wide and styled Latin letters and digits", () => {
    assert.equal(normalizeHandle("ｃｈｅｃｋｏｕｔ", "en"), "checkout");
    assert.equal(normalizeHandle("𝓼𝓴𝓪𝓽𝓮-２", "en"), "skate-2");
  });

  test("folds half-width katakana with its marks", () => {
    assert.equal(normalizeHandle("ｽｹｰﾄﾎﾞｰﾄﾞ", "ja"), "スケートボード");
    assert.equal(toHandle("ｽｹｰﾄﾎﾞｰﾄﾞ ﾃﾞｯｷ", "ja"), "スケートボード-デッキ");
  });

  test("leaves Thai and Korean spelling as typed", () => {
    assert.equal(normalizeHandle("น้ำดื่ม", "en"), "น้ำดื่ม");
    assert.equal(normalizeHandle("ㅋㅋㅠㅠ-티셔츠", "ko"), "ㅋㅋㅠㅠ-티셔츠");
  });
});

describe("toHandle", () => {
  test("drops accents from Latin letters", () => {
    assert.equal(toHandle("Café Rodé", "es"), "cafe-rode");
    assert.equal(toHandle("  --Skate--  ", "en"), "skate");
  });

  test("keeps letters and numbers in other scripts", () => {
    assert.equal(toHandle("لوح البرق", "ar"), "لوح-البرق");
    assert.equal(toHandle("Доска для скейта", "en"), "доска-для-скейта");
    assert.equal(toHandle("滑板 8.25", "en"), "滑板-8-25");
  });

  test("keeps the combining marks a script spells with", () => {
    const devanagari = toHandle("स्केटबोर्ड डेक", "en");
    assert.equal(devanagari, "स्केटबोर्ड-डेक");
    assert.ok(isHandle(devanagari));

    const vocalized = toHandle("لَوْح", "ar");
    assert.equal(vocalized, "لَوْح");
    assert.ok(isHandle(vocalized));
  });

  test("keeps Thai, Lao and Korean letters that have a compatibility form", () => {
    for (const [name, handle] of [
      ["น้ำดื่ม สำหรับ ทำ", "น้ำดื่ม-สำหรับ-ทำ"],
      ["ນ້ຳ ດື່ມ", "ນ້ຳ-ດື່ມ"],
      ["ㅋㅋㅋ 티셔츠", "ㅋㅋㅋ-티셔츠"],
    ] as const) {
      assert.equal(toHandle(name, "en"), handle);
      assert.ok(isHandle(handle), handle);
    }
  });

  test("keeps the joiners inside a word and drops loose ones", () => {
    for (const [name, handle] of [
      ["می\u200cخواهم", "می\u200cخواهم"],
      ["ශ්\u200dරී ලංකා", "ශ්\u200dරී-ලංකා"],
      ["র\u200d্যাম্প", "র\u200d্যাম্প"],
      ["می\u200c خواهم\u200c", "می-خواهم"],
      ["\u200d8\u200d", "8"],
    ] as const) {
      assert.equal(toHandle(name, "fa"), handle);
      assert.ok(isHandle(handle), JSON.stringify(handle));
    }
  });

  test("builds a valid handle from symbols, emoji and wide characters", () => {
    for (const [name, handle] of [
      ["Deck™ ❤️ 8", "decktm-8"],
      ["１️⃣ Ｄｅｃｋ", "1-deck"],
      ["★ ★ ★", ""],
      ["ϒ Deck", "deck"],
    ] as const) {
      assert.equal(toHandle(name, "en"), handle);
      assert.ok(handle === "" || isHandle(handle), handle);
    }
  });

  test("cuts a long name on a whole character", () => {
    const handle = toHandle("😀".repeat(3) + "𠮷".repeat(80), "en");
    assert.equal(Array.from(handle).length, 63);
    assert.ok(isHandle(handle));
  });
});
