import { useEffect, useState } from "preact/hooks";
import type { ColorScheme } from "../schema";
import { loadColorScheme, saveColorScheme } from "./storage";

/** Resolves `auto` against the browser/OS preference. */
export function resolveColorScheme(scheme: ColorScheme): "light" | "dark" {
  if (scheme !== "auto") {
    return scheme;
  }
  if (typeof matchMedia === "undefined") {
    return "light";
  }
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyColorScheme(scheme: ColorScheme): void {
  document.documentElement.dataset["wqfColorScheme"] = scheme;
}

/** Persisted appearance preference (`auto` follows the browser). */
export function useColorScheme(
  fallback?: ColorScheme,
): [ColorScheme, (scheme: ColorScheme) => void] {
  const [scheme, setScheme] = useState<ColorScheme>("auto");

  useEffect(() => {
    const stored = loadColorScheme();
    const fromDocument =
      (document.documentElement.dataset["wqfColorScheme"] as ColorScheme | undefined) ?? "auto";
    const next = stored ?? fallback ?? fromDocument;
    setScheme(next);
    applyColorScheme(next);
  }, [fallback]);

  const update = (next: ColorScheme): void => {
    setScheme(next);
    saveColorScheme(next);
    applyColorScheme(next);
  };

  return [scheme, update];
}
