"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { IconButton } from "./button";

/**
 * Accessible modal built on <dialog> (focus trap, Escape and backdrop close handled natively).
 * Render it conditionally or toggle `open`.
 */
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const trigger = document.activeElement;
    if (open && !d.open) {
      d.showModal();
      // showModal() moves focus to the first focusable element (the Close button); honour the chosen start instead.
      d.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    return () => {
      if (!open) return;
      d.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="ui-modal"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open && (
        <>
          <div className="ui-modal__head">
            <h2 id={titleId}>{title}</h2>
            <IconButton label="Close" className="ui-modal__close" onClick={onClose}>
              <X size={20} />
            </IconButton>
          </div>
          <div className="ui-modal__body">{children}</div>
          {footer && <div className="ui-modal__foot">{footer}</div>}
        </>
      )}
    </dialog>
  );
}
