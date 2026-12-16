import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { isExample } from "../demo";
import { formatDay } from "../logic/dates";
import { download } from "../logic/download";
import { plannedSteps, toIcs } from "../logic/ics";
import { parseImport, toCsv, toJson } from "../logic/io";
import type { Application } from "../types";

interface Props {
  apps: Application[];
  now: string;
  onImport: (apps: Application[]) => void;
  /** Missing on the board of an account: examples have no business on the user's other devices. */
  onExampleData?: () => void;
  /** Added to the question before deleting everything. */
  deleteNote?: string;
  onClear: () => void;
  onNotice: (text: string) => void;
}

interface Confirm {
  text: string;
  button: string;
  run: () => void;
}

const ENABLED_ITEM = "[role=menuitem]:not(:disabled)";

export function DataMenu({ apps, now, onImport, onExampleData, deleteNote, onClear, onNotice }: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const file = useRef<HTMLInputElement>(null);

  const close = (focusButton = true) => {
    setOpen(false);
    setConfirm(null);
    setError(null);
    if (focusButton) button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", onPointer);
    // focus the first item, like a native menu
    root.current?.querySelector<HTMLElement>(`${ENABLED_ITEM}, .confirm-box button`)?.focus();
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open, confirm, error]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = [...(root.current?.querySelectorAll<HTMLElement>(ENABLED_ITEM) ?? [])];
    if (!items.length) return;
    const index = items.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "ArrowDown" ? (index + 1) % items.length : (Math.max(index, 0) - 1 + items.length) % items.length;
    items[next]?.focus();
    e.preventDefault();
  }

  // anything the user typed in is worth a question before it's replaced; the examples aren't
  const worthAsking = apps.some((a) => !isExample(a));
  const planned = plannedSteps(apps, now);
  // the file name carries the date the same way the app shows it
  const fileName = (extension: string) => `applyboard-${formatDay(now)}.${extension}`;

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0];
    e.target.value = "";
    if (!chosen) return;
    // the largest board a browser can hold makes a backup of about 15 MB
    if (chosen.size > 20_000_000) {
      setError(t.importError.tooBig);
      setOpen(true);
      return;
    }
    let content: string;
    try {
      content = await chosen.text();
    } catch {
      // moved, deleted or not readable between choosing it and now
      setError(t.importError.unreadable);
      setOpen(true);
      return;
    }
    const result = parseImport(content, now, t);
    if (!result.ok) {
      setError(result.error);
      setOpen(true);
      return;
    }
    if (worthAsking) {
      setOpen(true);
      setError(null);
      setConfirm({
        text: t.menu.importWarning(result.apps.length, apps.length),
        button: t.menu.importButton,
        run: () => onImport(result.apps),
      });
    } else {
      onImport(result.apps);
      close();
    }
  }

  return (
    <div className="menu" ref={root} onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        className="icon"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t.menu.title}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="4.5" cy="10" r="1.3" />
          <circle cx="10" cy="10" r="1.3" />
          <circle cx="15.5" cy="10" r="1.3" />
        </svg>
      </button>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={onFile} data-testid="import-file" />

      {open && (
        <div className="menu-panel">
          {error ? (
            <div className="confirm-box" role="alert">
              <p>{error}</p>
              <div>
                <button type="button" onClick={() => close()}>
                  {t.menu.ok}
                </button>
              </div>
            </div>
          ) : confirm ? (
            <div className="confirm-box" role="alertdialog" aria-label={t.menu.confirm}>
              <p>{confirm.text}</p>
              <div>
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    confirm.run();
                    close();
                  }}
                >
                  {confirm.button}
                </button>
                <button type="button" onClick={() => setConfirm(null)}>
                  {t.menu.cancel}
                </button>
              </div>
            </div>
          ) : (
            <div role="menu" aria-label={t.menu.title}>
              <button
                type="button"
                role="menuitem"
                disabled={!apps.length}
                onClick={() => {
                  download(fileName("json"), "application/json", toJson(apps));
                  onNotice(t.menu.saved);
                  close();
                }}
              >
                {t.menu.exportJson} <span className="hint">JSON</span>
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={!apps.length}
                onClick={() => {
                  // the byte order mark makes Excel read the file as UTF-8, so Košice stays Košice
                  download(fileName("csv"), "text/csv", "\ufeff" + toCsv(apps, t));
                  close();
                }}
              >
                {t.menu.exportCsv} <span className="hint">CSV</span>
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={!planned.length}
                onClick={() => {
                  download(fileName("ics"), "text/calendar", toIcs(planned));
                  close();
                }}
              >
                {t.menu.exportIcs} <span className="hint">ICS</span>
              </button>
              <button type="button" role="menuitem" onClick={() => file.current?.click()}>
                {t.menu.import}
              </button>
              <hr />
              {onExampleData && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    if (worthAsking) {
                      setConfirm({
                        text: t.menu.examplesWarning(apps.length),
                        button: t.menu.examplesButton,
                        run: onExampleData,
                      });
                    } else {
                      onExampleData();
                      close();
                    }
                  }}
                >
                  {t.menu.examples}
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                className="danger-text"
                disabled={!apps.length}
                onClick={() =>
                  setConfirm({
                    text: [t.menu.deleteWarning(apps.length), deleteNote].filter(Boolean).join(" "),
                    button: t.menu.deleteButton,
                    run: onClear,
                  })
                }
              >
                {t.menu.deleteAll}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
