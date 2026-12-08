import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import type { ColorScheme, FeedbackMode } from "../../schema";
import { resolveColorScheme, useColorScheme } from "../useColorScheme";

export interface SettingsMenuProps {
  feedbackMode: FeedbackMode;
  onFeedbackModeChange: (mode: FeedbackMode) => void;
  allowFeedbackModeToggle: boolean;
}

const APPEARANCE_OPTIONS: { value: ColorScheme; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const FEEDBACK_OPTIONS: { value: FeedbackMode; label: string; description: string }[] = [
  {
    value: "immediate",
    label: "Immediate",
    description: "Check each answer as you go and see feedback right away.",
  },
  {
    value: "deferred",
    label: "Deferred",
    description: "Answer everything first; all questions are graded when you submit.",
  },
];

/** Top-right settings popover: appearance and feedback mode. */
export function SettingsMenu({
  feedbackMode,
  onFeedbackModeChange,
  allowFeedbackModeToggle,
}: SettingsMenuProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const [scheme, setScheme] = useColorScheme();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handlePointerDown = (event: PointerEvent): void => {
      if (containerRef.current !== null && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      class="wqf-settings"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        class="wqf-icon-button"
        aria-expanded={open}
        aria-controls="wqf-settings-panel"
        aria-label="Settings"
        title="Settings"
        onClick={() => {
          setOpen(!open);
        }}
      >
        <span aria-hidden="true">⚙</span>
      </button>

      {open && (
        <div id="wqf-settings-panel" class="wqf-settings__panel">
          <fieldset class="wqf-settings__group">
            <legend>Appearance</legend>
            {APPEARANCE_OPTIONS.map((option) => (
              <label key={option.value} class="wqf-settings__choice">
                <input
                  type="radio"
                  name="wqf-color-scheme"
                  checked={scheme === option.value}
                  onChange={() => {
                    setScheme(option.value);
                  }}
                />
                <span class="wqf-settings__choice-title">{option.label}</span>
                {option.value === "auto" && (
                  <span class="wqf-settings__choice-description">
                    Follow your browser or system preference (currently {resolveColorScheme("auto")}
                    ).
                  </span>
                )}
              </label>
            ))}
          </fieldset>

          {allowFeedbackModeToggle && (
            <fieldset class="wqf-settings__group">
              <legend>Feedback</legend>
              {FEEDBACK_OPTIONS.map((option) => (
                <label key={option.value} class="wqf-settings__choice">
                  <input
                    type="radio"
                    name="wqf-feedback-mode"
                    checked={feedbackMode === option.value}
                    onChange={() => {
                      onFeedbackModeChange(option.value);
                    }}
                  />
                  <span class="wqf-settings__choice-title">{option.label}</span>
                  <span class="wqf-settings__choice-description">{option.description}</span>
                </label>
              ))}
            </fieldset>
          )}
        </div>
      )}
    </div>
  );
}
