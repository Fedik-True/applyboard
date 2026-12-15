import { useEffect, useRef, useState } from "react";
import { parseImport, toCsv, toJson } from "../logic/io";
import type { Application } from "../types";

interface Props {
  apps: Application[];
  now: string;
  onImport: (apps: Application[]) => void;
  onExampleData: () => void;
  onClear: () => void;
  onNotice: (text: string) => void;
}

interface Confirm {
  text: string;
  button: string;
  run: () => void;
}

function download(name: string, type: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const plural = (n: number) => `${n} ${n === 1 ? "application" : "applications"}`;

export function DataMenu({ apps, now, onImport, onExampleData, onClear, onNotice }: Props) {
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
    root.current?.querySelector<HTMLElement>("[role=menuitem], .confirm-box button")?.focus();
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open, confirm, error]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = [...(root.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const index = items.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "ArrowDown" ? (index + 1) % items.length : (index - 1 + items.length) % items.length;
    items[next]?.focus();
    e.preventDefault();
  }

  // anything the user typed in is worth a question before it's replaced; the examples aren't
  const replaceWarning = (what: string) =>
    apps.length && !apps.every((a) => a.id.startsWith("demo-"))
      ? `${what} replaces the ${plural(apps.length)} on your board.`
      : null;

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0];
    e.target.value = "";
    if (!chosen) return;
    if (chosen.size > 5_000_000) {
      setError("That file is too big to be an applyboard backup.");
      setOpen(true);
      return;
    }
    const result = parseImport(await chosen.text(), now);
    if (!result.ok) {
      setError(result.error);
      setOpen(true);
      return;
    }
    const warning = replaceWarning(`Importing ${plural(result.apps.length)}`);
    if (warning) {
      setOpen(true);
      setConfirm({ text: warning, button: "Import", run: () => onImport(result.apps) });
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
        aria-label="Backup and data"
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
                  OK
                </button>
              </div>
            </div>
          ) : confirm ? (
            <div className="confirm-box" role="alertdialog" aria-label="Confirm">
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
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div role="menu" aria-label="Backup and data">
              <button
                type="button"
                role="menuitem"
                disabled={!apps.length}
                onClick={() => {
                  download(`applyboard-${now}.json`, "application/json", toJson(apps));
                  onNotice("Backup saved. Keep it somewhere safe.");
                  close();
                }}
              >
                Export a backup <span className="hint">JSON</span>
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={!apps.length}
                onClick={() => {
                  // the byte order mark makes Excel read the file as UTF-8, so Košice stays Košice
                  download(`applyboard-${now}.csv`, "text/csv", "﻿" + toCsv(apps));
                  close();
                }}
              >
                Export for a spreadsheet <span className="hint">CSV</span>
              </button>
              <button type="button" role="menuitem" onClick={() => file.current?.click()}>
                Import a backup…
              </button>
              <hr />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const warning = replaceWarning("Loading the examples");
                  if (warning) setConfirm({ text: warning, button: "Load examples", run: onExampleData });
                  else {
                    onExampleData();
                    close();
                  }
                }}
              >
                Show the example data
              </button>
              <button
                type="button"
                role="menuitem"
                className="danger-text"
                disabled={!apps.length}
                onClick={() =>
                  setConfirm({
                    text: `Delete all ${plural(apps.length)}? There's no undo for this. Export a backup first if you might want them back.`,
                    button: "Delete all",
                    run: onClear,
                  })
                }
              >
                Delete everything…
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
