import type { ComponentChildren, JSX } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";

export interface ModalProps {
  /** Id of the element that names the dialog (usually its heading). */
  labelledBy: string;
  onClose: () => void;
  /** Extra class on the `<dialog>`. */
  class?: string;
  id?: string;
  children: ComponentChildren;
}

/**
 * Native modal `<dialog>`, mounted open. Closes on `Escape` and backdrop
 * clicks, and returns focus to the control that opened it. On narrow screens
 * the stylesheet turns it into a bottom sheet.
 */
export function Modal({
  labelledBy,
  onClose,
  class: className,
  id,
  children,
}: ModalProps): JSX.Element {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    const opener = typeof document === "undefined" ? null : document.activeElement;
    if (dialog !== null && !dialog.open) {
      if (typeof dialog.showModal === "function") {
        dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
    }
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <dialog
      ref={ref}
      id={id}
      class={className === undefined ? "wqf-dialog" : `wqf-dialog ${className}`}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) {
          onClose();
        }
      }}
    >
      <div class="wqf-dialog__content">{children}</div>
    </dialog>
  );
}

export interface DialogHeaderProps {
  titleId: string;
  title: string;
  closeLabel: string;
  onClose: () => void;
  closeIcon: JSX.Element;
}

/** Sticky dialog header with a title and a neutral close button. */
export function DialogHeader({
  titleId,
  title,
  closeLabel,
  onClose,
  closeIcon,
}: DialogHeaderProps): JSX.Element {
  return (
    <header class="wqf-dialog__header">
      <h2 id={titleId} class="wqf-dialog__title">
        {title}
      </h2>
      <button
        type="button"
        class="wqf-icon-button wqf-icon-button--quiet"
        aria-label={closeLabel}
        title={closeLabel}
        onClick={onClose}
      >
        {closeIcon}
      </button>
    </header>
  );
}
