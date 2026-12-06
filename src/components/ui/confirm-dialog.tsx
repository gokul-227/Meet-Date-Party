"use client";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Button } from "./button";
import { Modal } from "./modal";

export type ConfirmOptions = {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Destructive actions get the danger style. */
  danger?: boolean;
};

/** Controlled confirmation dialog. Prefer `useConfirm()` to replace window.confirm() (CODE-010). */
export function ConfirmDialog({
  open,
  onConfirm,
  onCancel,
  busy,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger,
}: ConfirmOptions & { open: boolean; onConfirm: () => void; onCancel: () => void; busy?: boolean }) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <Button onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button variant="primary" className={danger ? "ui-btn--danger" : undefined} loading={busy} onClick={onConfirm} autoFocus>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {message && <div className="ui-confirm__msg">{message}</div>}
    </Modal>
  );
}

type Ask = (o: ConfirmOptions) => Promise<boolean>;
const Ctx = createContext<Ask | null>(null);

/** Mount once near the root; then `const confirm = useConfirm(); if (await confirm({...}))`. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<(v: boolean) => void>(undefined);
  const ask = useCallback<Ask>(
    (o) =>
      new Promise<boolean>((resolve) => {
        resolver.current?.(false);
        resolver.current = resolve;
        setOpts(o);
      }),
    [],
  );
  const done = (v: boolean) => {
    resolver.current?.(v);
    resolver.current = undefined;
    setOpts(null);
  };
  return (
    <Ctx.Provider value={ask}>
      {children}
      <ConfirmDialog open={!!opts} {...(opts ?? { title: "" })} onConfirm={() => done(true)} onCancel={() => done(false)} />
    </Ctx.Provider>
  );
}

/** Promise-based confirm. Falls back to window.confirm when no provider is mounted. */
export function useConfirm(): Ask {
  const ask = useContext(Ctx);
  return ask ?? (async (o) => window.confirm(o.title + (typeof o.message === "string" ? "\n\n" + o.message : "")));
}
