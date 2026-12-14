import type { JSX } from "preact";
import { useTranslate } from "../../i18n";
import { Modal } from "../Modal";
import { KEY_ATTRIBUTE, PRIMARY_KEYS } from "./keyboard";

export interface FinishDialogProps {
  /** Indexes of unanswered questions, listed as jump buttons. */
  unansweredIndexes: number[];
  /** Answered but unchecked questions (immediate mode). */
  uncheckedCount: number;
  onGoTo: (index: number) => void;
  onCancel: () => void;
  onFinish: () => void;
}

/** "Finish the quiz?" confirmation listing what is still open. */
export function FinishDialog({
  unansweredIndexes,
  uncheckedCount,
  onGoTo,
  onCancel,
  onFinish,
}: FinishDialogProps): JSX.Element {
  const t = useTranslate();
  return (
    <Modal labelledBy="wqf-confirm-title" class="wqf-confirm" onClose={onCancel}>
      <h2 id="wqf-confirm-title" class="wqf-dialog__title">
        {t("confirm.title")}
      </h2>
      {unansweredIndexes.length > 0 && (
        <>
          <p>
            {t(
              unansweredIndexes.length === 1
                ? "confirm.unanswered.one"
                : "confirm.unanswered.other",
              { count: unansweredIndexes.length },
            )}
          </p>
          <ul class="wqf-confirm__list">
            {unansweredIndexes.map((index) => (
              <li key={index}>
                <button
                  type="button"
                  class="wqf-button wqf-button--secondary wqf-button--small"
                  onClick={() => onGoTo(index)}
                >
                  {t("confirm.goTo", { number: index + 1 })}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {uncheckedCount > 0 && (
        <p>
          {t(uncheckedCount === 1 ? "confirm.unchecked.one" : "confirm.unchecked.other", {
            count: uncheckedCount,
          })}
        </p>
      )}
      <div class="wqf-dialog__actions">
        <button type="button" class="wqf-button wqf-button--secondary" autoFocus onClick={onCancel}>
          {t("confirm.keepAnswering")}
        </button>
        <button
          type="button"
          class="wqf-button wqf-button--primary"
          {...{ [KEY_ATTRIBUTE]: "primary" }}
          aria-keyshortcuts={PRIMARY_KEYS}
          onClick={onFinish}
        >
          {t("confirm.finish")}
        </button>
      </div>
    </Modal>
  );
}
