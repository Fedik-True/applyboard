import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { formatDay, parseDay } from "../logic/dates";
import type { Day } from "../types";
import { Calendar } from "./Calendar";

interface Props {
  id: string;
  label: React.ReactNode;
  /** What's in the box, finished or not: "24.12.2026", but also "24.1" while typing. */
  value: string;
  onChange: (value: string) => void;
  now: Day;
  /** Days after this one can't be picked. */
  max?: Day;
  /** Extra attributes for the input: aria-invalid and the like. */
  invalid?: object;
}

/**
 * A date as DD.MM.YYYY. The browser's own date input can't promise that: it follows the language
 * of the browser, so the same page shows 12/24/2026 to one person and 24.12.2026 to another.
 */
export function DateField({ id, label, value, onChange, now, max, invalid }: Props) {
  const { t } = useI18n();
  const button = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const open = position !== null;

  function toggle() {
    if (open) return setPosition(null);
    const box = root.current!.getBoundingClientRect();
    // the form scrolls, so the calendar is placed on the screen instead, above the field when there's no room below
    const [width, height] = [252, 300];
    const below = box.bottom + 4;
    setPosition({
      left: Math.max(8, Math.min(box.left, window.innerWidth - width - 8)),
      top: below + height <= window.innerHeight ? below : Math.max(8, box.top - height - 4),
    });
  }

  useEffect(() => {
    if (!open) return;
    const close = () => setPosition(null);
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return (
    <div
      className="date-field"
      ref={root}
      onKeyDown={(e) => {
        if (!open || e.key !== "Escape") return;
        // closes the calendar only; without this the whole form would close
        e.preventDefault();
        e.stopPropagation();
        setPosition(null);
        button.current?.focus();
      }}
    >
      <label htmlFor={id}>
        {label}
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          maxLength={14}
          placeholder={t.date.format}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => {
            const day = parseDay(value);
            if (day) onChange(formatDay(day));
          }}
          {...invalid}
        />
      </label>
      <button
        ref={button}
        type="button"
        className="icon"
        aria-label={t.date.openCalendar}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={toggle}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M3.5 5h13v11.5h-13zM3.5 8.5h13M7 3v3M13 3v3" />
        </svg>
      </button>
      {open && (
        <div className="calendar-pop" style={position}>
          <Calendar
            selected={parseDay(value)}
            now={now}
            max={max}
            onPick={(day) => {
              onChange(formatDay(day));
              setPosition(null);
              button.current?.focus();
            }}
          />
        </div>
      )}
    </div>
  );
}
