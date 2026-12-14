import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import type { ColorScheme, FeedbackMode } from "../../schema";
import { useTranslate, type MessageKey } from "../i18n";
import { downloadFile } from "../download";
import { clearAllData, clearQuizData, exportBackup, parseBackup, restoreBackup } from "../storage";
import { resolveColorScheme, useColorScheme } from "../useColorScheme";
import { Icon } from "./Icon";
import { DialogHeader, Modal } from "./Modal";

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
  /** Shows a "Keyboard shortcuts" action when provided. */
  onShowShortcuts?: () => void;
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
  onShowShortcuts,
}: SettingsMenuProps): JSX.Element {
  const t = useTranslate();
  const [open, setOpen] = useState(false);
  const [scheme, setScheme] = useColorScheme(defaultColorScheme);
  const [restoreMessage, setRestoreMessage] = useState<string | undefined>(undefined);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const backup = (): void => {
    const date = new Date().toISOString().slice(0, 10);
    downloadFile(
      `${JSON.stringify(exportBackup(), null, 2)}\n`,
      `wqf-backup-${date}.json`,
      "application/json",
    );
  };

  const restore = async (file: File): Promise<void> => {
    const parsed = parseBackup(await file.text());
    if (!parsed.ok) {
      setRestoreMessage(t(`settings.restoreError.${parsed.reason}` as MessageKey));
      return;
    }
    if (!confirm(t("settings.restoreConfirm"))) {
      return;
    }
    const count = restoreBackup(parsed.entries);
    setRestoreMessage(t("settings.restoreDone", { count }));
    location.reload();
  };

  const clear = (action: () => void): void => {
    if (!confirm(t("settings.clearConfirm"))) {
      return;
    }
    action();
    setOpen(false);
    location.reload();
  };

  const systemScheme = resolveColorScheme("auto");
  const close = (): void => {
    setOpen(false);
  };

  return (
    <div class="wqf-settings">
      <button
        type="button"
        class="wqf-icon-button wqf-icon-button--text"
        aria-expanded={open}
        aria-controls="wqf-settings-panel"
        aria-haspopup="dialog"
        aria-label={t("common.settings")}
        title={t("common.settings")}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <Icon name="settings" />
        <span class="wqf-icon-button__label">{t("common.settings")}</span>
      </button>

      {open && (
        <Modal
          id="wqf-settings-panel"
          class="wqf-settings__panel"
          labelledBy="wqf-settings-title"
          onClose={close}
        >
          <DialogHeader
            titleId="wqf-settings-title"
            title={t("common.settings")}
            closeLabel={t("settings.close")}
            onClose={close}
            closeIcon={<Icon name="close" />}
          />
          <div class="wqf-settings__body">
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

            {onShowShortcuts !== undefined && (
              <div class="wqf-settings__group">
                <button
                  type="button"
                  class="wqf-button wqf-button--secondary"
                  aria-keyshortcuts="?"
                  onClick={() => {
                    setOpen(false);
                    onShowShortcuts();
                  }}
                >
                  {t("shortcuts.title")}
                </button>
              </div>
            )}

            <fieldset class="wqf-settings__group wqf-settings__group--data">
              <legend>{t("settings.data")}</legend>
              <p class="wqf-settings__choice-description">{t("settings.dataDescription")}</p>
              <div class="wqf-settings__backup">
                <button type="button" class="wqf-button wqf-button--secondary" onClick={backup}>
                  {t("settings.backup")}
                </button>
                <button
                  type="button"
                  class="wqf-button wqf-button--secondary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {t("settings.restore")}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  class="wqf-visually-hidden"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    if (file !== undefined) {
                      void restore(file);
                    }
                  }}
                />
              </div>
              {restoreMessage !== undefined && (
                <p class="wqf-help" role="status">
                  {restoreMessage}
                </p>
              )}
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
        </Modal>
      )}
    </div>
  );
}
