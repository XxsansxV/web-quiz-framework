import type { JSX } from "preact";
import { useTranslate } from "../../i18n";
import { KEY_ATTRIBUTE, PRIMARY_KEYS } from "./keyboard";
import { Modal } from "../Modal";

export interface IntegrityWarningProps {
  /** Leaves recorded so far in this attempt. */
  leaves: number;
  /** Leaves left before the attempt is submitted (`focusLoss: "submit"`). */
  leavesLeft?: number;
  /** Offer to go back to full screen. */
  fullscreen: boolean;
  onReturn: () => void;
}

/** Shown after the learner leaves the quiz (`focusLoss: "warn"` or `"submit"`). */
export function IntegrityWarning({
  leaves,
  leavesLeft,
  fullscreen,
  onReturn,
}: IntegrityWarningProps): JSX.Element {
  const t = useTranslate();
  return (
    <Modal labelledBy="wqf-integrity-warning-title" class="wqf-confirm" onClose={onReturn}>
      <h2 id="wqf-integrity-warning-title" class="wqf-dialog__title">
        {t("integrity.warning.title")}
      </h2>
      <p>{t("integrity.warning.body", { count: leaves })}</p>
      {leavesLeft !== undefined && (
        <p>
          <strong>
            {t(
              leavesLeft === 1
                ? "integrity.warning.remaining.one"
                : "integrity.warning.remaining.other",
              { count: leavesLeft },
            )}
          </strong>
        </p>
      )}
      <div class="wqf-dialog__actions">
        <button
          type="button"
          class="wqf-button wqf-button--primary"
          autoFocus
          {...{ [KEY_ATTRIBUTE]: "primary" }}
          aria-keyshortcuts={PRIMARY_KEYS}
          onClick={onReturn}
        >
          {t(fullscreen ? "integrity.warning.fullscreen" : "integrity.warning.return")}
        </button>
      </div>
    </Modal>
  );
}
