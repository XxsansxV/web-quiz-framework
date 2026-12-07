import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const engineDirectory = fileURLToPath(new URL("../../src/engine", import.meta.url));

function engineFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...engineFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith(".ts")) {
      files.push(fullPath);
    }
  }
  return files;
}

describe("engine purity", () => {
  const files = engineFiles(engineDirectory);

  it("finds the engine sources", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it("imports only relative modules (no Node built-ins, Preact, or DOM libraries)", () => {
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      const specifiers = [...source.matchAll(/from\s+["']([^"']+)["']/g)].map(
        (match) => match[1] ?? "",
      );
      for (const specifier of specifiers) {
        expect(specifier.startsWith("."), `${file} imports "${specifier}"`).toBe(true);
      }
    }
  });

  it("never touches DOM globals", () => {
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/\b(window|document|localStorage)\s*(?:\.\s*[A-Za-z_$]|\[)/);
    }
  });
});
