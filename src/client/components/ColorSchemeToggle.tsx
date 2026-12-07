import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import { loadColorScheme, saveColorScheme } from "../storage";
import type { ColorScheme } from "../../schema";

function resolveScheme(scheme: ColorScheme): "light" | "dark" {
  if (scheme !== "auto") {
    return scheme;
  }
  if (typeof matchMedia === "undefined") {
    return "light";
  }
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyScheme(scheme: ColorScheme): void {
  document.documentElement.dataset["wqfColorScheme"] = scheme;
}

/** Light/dark toggle persisted across pages. */
export function ColorSchemeToggle(): JSX.Element {
  const [scheme, setScheme] = useState<ColorScheme>("auto");

  useEffect(() => {
    const stored = loadColorScheme();
    setScheme(stored);
    applyScheme(stored);
  }, []);

  const current = resolveScheme(scheme);
  const next = current === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      class="wqf-scheme-toggle"
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      onClick={() => {
        setScheme(next);
        saveColorScheme(next);
        applyScheme(next);
      }}
    >
      <span aria-hidden="true">{current === "dark" ? "☀" : "☾"}</span>
    </button>
  );
}
