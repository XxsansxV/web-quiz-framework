import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import type { ColorScheme, FeedbackMode } from "../../schema";
import { useTranslate, type MessageKey } from "../i18n";
import { clearAllData, clearQuizData } from "../storage";
import { resolveColorScheme, useColorScheme } from "../useColorScheme";

export interface SettingsMenuProps {
  feedbackMode: FeedbackMode;
  onFeedbackModeChange: (mode: FeedbackMode) => void;
  allowFeedbackModeToggle: boolean;
  /** Initial appearance when the learner has no saved preference. */
  defaultColorScheme?: ColorScheme;
  /** Shows a print/handout action when provided. */
  onPrint?: () => void;
  /** Enables the "clear this quiz's data" action. */
  quizSlug?: string;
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

/** Settings dialog: appearance, feedback mode, print, and saved-data actions. */
export function SettingsMenu({
  feedbackMode,
  onFeedbackModeChange,
  allowFeedbackModeToggle,
  defaultColorScheme,
  onPrint,
  quizSlug,
}: SettingsMenuProps): JSX.Element {
  const t = useTranslate();
  const [open, setOpen] = useState(false);
  const [scheme, setScheme] = useColorScheme(defaultColorScheme);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const dialog = dialogRef.current;
    if (dialog === null || dialog.open) {
      return;
    }
    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
  }, [open]);

  const clear = (action: () => void): void => {
    if (!confirm(t("settings.clearConfirm"))) {
      return;
    }
    action();
    setOpen(false);
    location.reload();
  };

  const systemScheme = resolveColorScheme("auto");

  return (
    <div class="wqf-settings">
      <button
        type="button"
        class="wqf-icon-button"
        aria-expanded={open}
        aria-controls="wqf-settings-panel"
        aria-haspopup="dialog"
        aria-label={t("common.settings")}
        title={t("common.settings")}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <span aria-hidden="true">⚙</span>
      </button>

      {open && (
        <dialog
          id="wqf-settings-panel"
          class="wqf-settings__panel"
          ref={dialogRef}
          aria-label={t("common.settings")}
          onCancel={() => {
            setOpen(false);
          }}
          onClose={() => {
            setOpen(false);
          }}
          onClick={(event) => {
            if (event.target === dialogRef.current) {
              setOpen(false);
            }
          }}
        >
          <div class="wqf-settings__content">
            <header class="wqf-settings__header">
              <h2>{t("common.settings")}</h2>
              <button
                type="button"
                class="wqf-icon-button wqf-settings__close"
                aria-label={t("settings.close")}
                onClick={() => {
                  setOpen(false);
                }}
              >
                ✕
              </button>
            </header>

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

            <fieldset class="wqf-settings__group">
              <legend>{t("settings.data")}</legend>
              <p class="wqf-settings__choice-description">{t("settings.dataDescription")}</p>
              {quizSlug !== undefined && (
                <button
                  type="button"
                  class="wqf-button wqf-button--secondary wqf-button--danger"
                  onClick={() => {
                    clear(() => clearQuizData(quizSlug));
                  }}
                >
                  {t("settings.clearQuizData")}
                </button>
              )}
              <button
                type="button"
                class="wqf-button wqf-button--secondary wqf-button--danger"
                onClick={() => {
                  clear(() => clearAllData());
                }}
              >
                {t("settings.clearAllData")}
              </button>
            </fieldset>
          </div>
        </dialog>
      )}
    </div>
  );
}
