import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import type { ColorScheme, FeedbackMode } from "../../schema";
import { useTranslate, type MessageKey } from "../i18n";
import { resolveColorScheme, useColorScheme } from "../useColorScheme";

export interface SettingsMenuProps {
  feedbackMode: FeedbackMode;
  onFeedbackModeChange: (mode: FeedbackMode) => void;
  allowFeedbackModeToggle: boolean;
  /** Initial appearance when the learner has no saved preference. */
  defaultColorScheme?: ColorScheme;
  /** Shows a print/handout action when provided. */
  onPrint?: () => void;
}

const APPEARANCE_OPTIONS: { value: ColorScheme; labelKey: MessageKey }[] = [
  { value: "auto", labelKey: "settings.auto" },
  { value: "light", labelKey: "settings.light" },
  { value: "dark", labelKey: "settings.dark" },
];

const FEEDBACK_OPTIONS: {
  value: FeedbackMode;
  labelKey: MessageKey;
  descriptionKey: MessageKey;
}[] = [
  {
    value: "immediate",
    labelKey: "settings.immediate",
    descriptionKey: "settings.immediateDescription",
  },
  {
    value: "deferred",
    labelKey: "settings.deferred",
    descriptionKey: "settings.deferredDescription",
  },
];

/** Top-right settings popover: appearance and feedback mode. */
export function SettingsMenu({
  feedbackMode,
  onFeedbackModeChange,
  allowFeedbackModeToggle,
  defaultColorScheme,
  onPrint,
}: SettingsMenuProps): JSX.Element {
  const t = useTranslate();
  const [open, setOpen] = useState(false);
  const [scheme, setScheme] = useColorScheme(defaultColorScheme);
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

  const systemScheme = resolveColorScheme("auto");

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
        aria-label={t("common.settings")}
        title={t("common.settings")}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <span aria-hidden="true">⚙</span>
      </button>

      {open && (
        <div id="wqf-settings-panel" class="wqf-settings__panel">
          <fieldset class="wqf-settings__group">
            <legend>{t("settings.appearance")}</legend>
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
                <span class="wqf-settings__choice-title">{t(option.labelKey)}</span>
                {option.value === "auto" && (
                  <span class="wqf-settings__choice-description">
                    {t("settings.autoDescription", {
                      scheme: t(systemScheme === "dark" ? "settings.dark" : "settings.light"),
                    })}
                  </span>
                )}
              </label>
            ))}
          </fieldset>

          {allowFeedbackModeToggle && (
            <fieldset class="wqf-settings__group">
              <legend>{t("settings.feedback")}</legend>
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
                  <span class="wqf-settings__choice-title">{t(option.labelKey)}</span>
                  <span class="wqf-settings__choice-description">{t(option.descriptionKey)}</span>
                </label>
              ))}
            </fieldset>
          )}

          {onPrint !== undefined && (
            <div class="wqf-settings__group">
              <button
                type="button"
                class="wqf-button wqf-button--secondary"
                onClick={() => {
                  setOpen(false);
                  onPrint();
                }}
              >
                {t("settings.print")}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
