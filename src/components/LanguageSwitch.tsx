import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { LANG_LABEL, LANGS, MESSAGES } from "../i18n/languages";
import { Flag } from "./Flag";

/** The flag of the current language; a click opens the list of all of them. */
export function LanguageSwitch() {
  const { lang, t, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    root.current?.querySelector<HTMLElement>("[aria-checked=true]")?.focus();
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open) return;
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") {
      setOpen(false);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const items = [...(root.current?.querySelectorAll<HTMLElement>("[role=menuitemradio]") ?? [])];
      const index = items.indexOf(document.activeElement as HTMLElement);
      items[(index + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
    }
  }

  return (
    <div className="lang-menu" ref={root} onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        className="icon"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${t.language}: ${t.languageName}`}
        title={t.language}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <Flag lang={lang} />
      </button>
      {open && (
        <div className="menu-panel">
          <div role="menu" aria-label={t.language}>
            {LANGS.map((code) => (
              <button
                key={code}
                type="button"
                role="menuitemradio"
                lang={code}
                aria-checked={code === lang}
                // two letters say little to a screen reader
                aria-label={`${LANG_LABEL[code]}, ${MESSAGES[code].languageName}`}
                onClick={() => {
                  setLang(code);
                  close();
                }}
              >
                <Flag lang={code} />
                <span className="code">{LANG_LABEL[code]}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
