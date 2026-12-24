import type { JSX } from "preact";
import { useTranslate } from "../../i18n";
import { Modal } from "../Modal";
import { KEY_ATTRIBUTE, PRIMARY_KEYS } from "./keyboard";
import { useRef, useState } from "preact/hooks";

export interface PasswordDialogProps {
  message?: string;
  onSubmit: (candidate: string) => Promise<boolean>;
  onCancel: () => void;
}

export function PasswordDialog({ message, onSubmit, onCancel }: PasswordDialogProps): JSX.Element {
  const t = useTranslate();
  const [candidate, setCandidate] = useState("");
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (candidate === "" || checking) return;
    setChecking(true);
    const ok = await onSubmit(candidate);
    setChecking(false);
    if (!ok) {
      setFailed(true);
      inputRef.current?.focus();
    }
  }

  return (
    <Modal labelledBy="wqf-password-title" class="wqf-confirm" onClose={onCancel}>
      <h2 id="wqf-password-title" class="wqf-dialog__title">
        {t("password.title")}
      </h2>
      <p>{message ?? t("password.message")}</p>
      <form onSubmit={handleSubmit}>
        <label for="wqf-password-input">{t("password.label")}</label>
        <input
          id="wqf-password-input"
          ref={inputRef}
          type="password"
          class="wqf-field"
          autoComplete="current-password"
          autoFocus
          value={candidate}
          onInput={(e) => setCandidate(e.currentTarget.value)}
          aria-invalid={failed}
          aria-describedby={failed ? "wqf-password-error" : undefined}
        />
        {failed && (
          <p id="wqf-password-error" role="alert">
            {t("password.incorrect")}
          </p>
        )}
        <div class="wqf-dialog__actions">
          <button type="button" class="wqf-button wqf-button--secondary" onClick={onCancel}>
            {t("password.cancel")}
          </button>
          <button
            type="submit"
            class="wqf-button wqf-button--primary"
            disabled={checking}
            {...{ [KEY_ATTRIBUTE]: "primary" }}
            aria-keyshortcuts={PRIMARY_KEYS}
          >
            {t("password.submit")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
