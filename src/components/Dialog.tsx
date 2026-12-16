import { useEffect, useId, useRef, type ReactNode } from "react";
import { useI18n } from "../i18n";

interface Props {
  title: string;
  onClose: () => void;
  onSubmit?: () => void;
  footer: ReactNode;
  children: ReactNode;
}

/** A window over the board, in the same shape as the editor. */
export function Dialog({ title, onClose, onSubmit, footer, children }: Props) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    // jsdom has no showModal; the open attribute is enough there
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    dialog.querySelector<HTMLElement>("[data-first]")?.focus();
    return () => {
      if (dialog.open && typeof dialog.close === "function") dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="editor"
      aria-labelledby={id}
      // in development React opens, closes and reopens the dialog, so check it's still closed
      onClose={() => !ref.current?.open && onClose()}
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit?.();
        }}
      >
        <header>
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon" onClick={onClose} aria-label={t.editor.close}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="m5 5 10 10M15 5 5 15" />
            </svg>
          </button>
        </header>
        <div className="fields">{children}</div>
        <footer>{footer}</footer>
      </form>
    </dialog>
  );
}
