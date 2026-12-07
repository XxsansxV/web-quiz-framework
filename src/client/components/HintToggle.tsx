import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { RichContent } from "./RichContent";

export interface HintToggleProps {
  html: string;
}

/** Collapsible hint; opening it never affects scoring. */
export function HintToggle({ html }: HintToggleProps): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <div class="wqf-hint">
      <button
        type="button"
        class="wqf-hint__toggle"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {open ? "Hide hint" : "Show hint"}
      </button>
      {open && <RichContent html={html} class="wqf-hint__content" />}
    </div>
  );
}
