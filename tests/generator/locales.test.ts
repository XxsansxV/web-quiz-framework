import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EN_MESSAGES } from "../../src/client/i18n";
import {
  bundledMessages,
  LOCALES_DIR,
  localeDirection,
  resolveMessages,
} from "../../src/generator/locales";

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? "").sort();
}

const files = readdirSync(LOCALES_DIR).filter((file) => file.endsWith(".json"));

describe("bundled locales", () => {
  it("ships at least the documented languages", () => {
    expect(files.sort()).toEqual(
      expect.arrayContaining(["ar.json", "de.json", "es.json", "fr.json", "id.json"]),
    );
  });

  it.each(files)("%s translates every English key with the same placeholders", (file) => {
    const messages = JSON.parse(readFileSync(join(LOCALES_DIR, file), "utf8")) as Record<
      string,
      string
    >;
    expect(Object.keys(messages).sort()).toEqual(Object.keys(EN_MESSAGES).sort());
    for (const [key, english] of Object.entries(EN_MESSAGES)) {
      const translated = messages[key] ?? "";
      expect(translated.trim(), key).not.toBe("");
      expect(placeholders(translated), key).toEqual(placeholders(english));
    }
  });
});

describe("locale resolution", () => {
  it("falls back from a regional tag to its language, and English to nothing", () => {
    expect(bundledMessages("fr-CA")["intro.start"]).toBe("Commencer le quiz");
    expect(bundledMessages("de_AT")["intro.start"]).toBe("Quiz starten");
    expect(bundledMessages("en")).toEqual({});
    expect(bundledMessages("xx")).toEqual({});
    expect(bundledMessages("../package")).toEqual({});
  });

  it("lets site overrides win over the bundled translation", () => {
    const messages = resolveMessages("es", { "intro.start": "¡Vamos!" });
    expect(messages["intro.start"]).toBe("¡Vamos!");
    expect(messages["quiz.check"]).toBe("Comprobar respuesta");
  });

  it("detects right-to-left languages", () => {
    expect(localeDirection("ar")).toBe("rtl");
    expect(localeDirection("he-IL")).toBe("rtl");
    expect(localeDirection("fa")).toBe("rtl");
    expect(localeDirection("en-US")).toBe("ltr");
    expect(localeDirection("fr")).toBe("ltr");
    expect(localeDirection("ckb-IQ")).toBe("rtl");
    expect(localeDirection("pa-Arab")).toBe("rtl");
    expect(localeDirection("ug-Cyrl")).toBe("ltr");
    expect(localeDirection("ar-Latn")).toBe("ltr");
  });
});
