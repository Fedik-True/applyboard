import { useEffect, useId, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { sameCompany } from "../logic/board";
import { clockTime, formatDay, parseDay, parseTime, today } from "../logic/dates";
import { download } from "../logic/download";
import { toIcs } from "../logic/ics";
import { MAX, newId } from "../logic/io";
import { CLOSED_REASONS, STAGES, type Application, type ClosedReason, type Draft, type Stage } from "../types";
import { DateField } from "./DateField";

export type EditorTarget = { kind: "new"; stage: Stage } | { kind: "edit"; id: string };

interface Props {
  target: EditorTarget;
  app?: Application;
  /** The whole board, to notice a company that's already on it. */
  apps: Application[];
  now: string;
  sources: string[];
  onClose: () => void;
  onSave: (draft: Draft) => void;
  onDelete: () => void;
}

interface Form {
  company: string;
  role: string;
  stage: Stage;
  closedReason: ClosedReason | "";
  /** Dates and times are kept as typed, "24.12.2026" and "9:30", and checked on saving. */
  appliedOn: string;
  stepWhat: string;
  stepDate: string;
  stepTime: string;
  location: string;
  salary: string;
  source: string;
  url: string;
  contact: string;
  notes: string;
}

function initial(target: EditorTarget, app?: Application): Form {
  return {
    company: app?.company ?? "",
    role: app?.role ?? "",
    stage: app?.stage ?? (target.kind === "new" ? target.stage : "wishlist"),
    closedReason: app?.closedReason ?? "",
    // back on the wishlist means not sent, whatever date is left over from before
    appliedOn: app?.appliedOn && app.stage !== "wishlist" ? formatDay(app.appliedOn) : "",
    stepWhat: app?.nextStep?.what ?? "",
    stepDate: app?.nextStep ? formatDay(app.nextStep.date) : "",
    stepTime: app?.nextStep?.time ?? "",
    location: app?.location ?? "",
    salary: app?.salary ?? "",
    source: app?.source ?? "",
    url: app?.url ?? "",
    contact: app?.contact ?? "",
    notes: app?.notes ?? "",
  };
}

const isLink = (url: string) => /^https?:\/\/\S+$/i.test(url.trim());

export function Editor({ target, app, apps, now, sources, onClose, onSave, onDelete }: Props) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const isNew = target.kind === "new";
  const companyRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const pressedOutside = useRef(false);
  const [start] = useState<Form>(() => initial(target, app));
  const [form, setForm] = useState<Form>(start);
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [confirm, setConfirm] = useState<"delete" | "discard" | null>(null);
  const uid = useId();
  const field = (name: keyof Form) => `${uid}-${name}`;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // jsdom has no showModal; the open attribute is enough there
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    // the browser focuses the first thing it finds, the close button, and typing a space there closes the form
    if (isNew) companyRef.current?.focus();
    return () => {
      if (dialog.open && typeof dialog.close === "function") dialog.close();
    };
  }, [isNew]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    // typing on is an answer to "discard your changes?"; the next Escape has to ask again
    setConfirm(null);
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const changed = (Object.keys(start) as (keyof Form)[]).some((key) => form[key] !== start[key]);

  // closing the tab or reloading would lose what's typed: let the browser ask first
  useEffect(() => {
    if (!changed) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed]);

  // the desktop app asks before it closes; a second try closes it
  useEffect(() => {
    if (!changed || confirm === "discard") return;
    const ask = (e: Event) => {
      e.preventDefault();
      setConfirm("discard");
    };
    window.addEventListener("applyboard:close", ask);
    return () => window.removeEventListener("applyboard:close", ask);
  }, [changed, confirm]);

  /** Escape and a click outside are easy to do by accident, so they don't throw away what was typed. */
  function leave() {
    if (changed && confirm !== "discard") setConfirm("discard");
    else onClose();
  }

  function stampNote() {
    const before = form.notes.trimEnd();
    const notes = `${before}${before ? "\n\n" : ""}${formatDay(today())} ${clockTime()} – `;
    if (notes.length > MAX.notes) return;
    set("notes", notes);
    // after React has put the new text in, continue typing right behind the date
    requestAnimationFrame(() => {
      const area = notesRef.current;
      if (!area) return;
      area.focus();
      area.setSelectionRange(area.value.length, area.value.length);
      area.scrollTop = area.scrollHeight;
    });
  }

  const stepDate = parseDay(form.stepDate);
  const stepTime = parseTime(form.stepTime);
  const step = stepDate
    ? { what: form.stepWhat.trim() || t.editor.defaultStep, date: stepDate, ...(stepTime ? { time: stepTime } : {}) }
    : null;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const found: typeof errors = {};
    if (!form.company.trim()) found.company = t.editor.errors.company;
    if (!form.role.trim()) found.role = t.editor.errors.role;
    // in the order they are on the form, because the first one gets the focus
    const appliedOn = form.stage === "wishlist" ? null : parseDay(form.appliedOn);
    if (form.stage !== "wishlist" && form.appliedOn.trim()) {
      if (!appliedOn) found.appliedOn = t.editor.errors.date;
      else if (appliedOn > now) found.appliedOn = t.editor.errors.future;
    }
    if (form.stage !== "closed") {
      if (form.stepDate.trim() ? !stepDate : form.stepWhat.trim() || form.stepTime.trim())
        found.stepDate = form.stepDate.trim() ? t.editor.errors.date : t.editor.errors.stepDate;
      if (form.stepTime.trim() && !stepTime) found.stepTime = t.editor.errors.time;
    }
    if (form.url.trim() && !isLink(form.url)) found.url = t.editor.errors.url;
    if (Object.keys(found).length) {
      setErrors(found);
      const first = Object.keys(found)[0] as keyof Form;
      document.getElementById(field(first))?.focus();
      return;
    }
    onSave({
      company: form.company.trim(),
      role: form.role.trim(),
      stage: form.stage,
      closedReason: form.stage === "closed" ? form.closedReason || null : null,
      // an empty date means today, or never for something that ended before it was sent
      ...(form.stage === "wishlist" ? {} : { appliedOn: appliedOn ?? (form.stage === "closed" ? null : now) }),
      nextStep: form.stage === "closed" ? null : step,
      location: form.location.trim(),
      salary: form.salary.trim(),
      source: form.source.trim(),
      url: form.url.trim(),
      contact: form.contact.trim(),
      notes: form.notes,
    });
  }

  const duplicates = isNew ? sameCompany(apps, form.company) : [];
  const allSources = [...new Set([...sources, ...t.editor.sources])];
  const errorFor = (name: keyof Form) =>
    errors[name] ? (
      <span className="error" id={`${field(name)}-error`}>
        {errors[name]}
      </span>
    ) : null;
  const invalid = (name: keyof Form) =>
    errors[name] ? { "aria-invalid": true, "aria-describedby": `${field(name)}-error` } : {};

  const appliedField = (
    <div className="field">
      <DateField
        id={field("appliedOn")}
        label={t.editor.appliedOn}
        value={form.appliedOn}
        onChange={(value) => set("appliedOn", value)}
        now={now}
        max={now}
        invalid={invalid("appliedOn")}
      />
      {errorFor("appliedOn")}
      {!form.appliedOn && (
        <span className="hint">{form.stage === "closed" ? t.editor.emptyIfNever : t.editor.emptyForToday}</span>
      )}
    </div>
  );

  return (
    <dialog
      ref={dialogRef}
      className="editor"
      aria-labelledby={`${uid}-title`}
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
      // the browser may close the dialog on its own, for example on a second Escape in a row
      // the event arrives late: in development React opens, closes and reopens the dialog, so check it's still closed
      onClose={() => !dialogRef.current?.open && onClose()}
      onPointerDown={(e) => {
        pressedOutside.current = e.target === dialogRef.current;
      }}
      onClick={(e) => {
        // a click on the backdrop lands on the dialog element itself, but so does selecting text in a
        // field and letting go of the mouse outside: only a press that started outside counts
        if (e.target === dialogRef.current && pressedOutside.current) leave();
      }}
    >
      <form onSubmit={submit} noValidate>
        <header>
          <h2 id={`${uid}-title`}>{isNew ? t.editor.newTitle : (app?.company ?? start.company)}</h2>
          <button type="button" className="icon" onClick={onClose} aria-label={t.editor.close}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="m5 5 10 10M15 5 5 15" />
            </svg>
          </button>
        </header>

        <div className="fields">
          <div className="row two">
            <div className="field">
              <label htmlFor={field("company")}>
                {t.editor.company}
                <input
                  ref={companyRef}
                  maxLength={MAX.company}
                  id={field("company")}
                  value={form.company}
                  onChange={(e) => set("company", e.target.value)}
                  autoComplete="off"
                  {...invalid("company")}
                />
              </label>
              {errorFor("company")}
              {duplicates.length > 0 && (
                <span className="notice" role="status">
                  {t.editor.duplicate(duplicates.map((a) => `${a.role} (${t.stage[a.stage].label})`).join(", "))}
                </span>
              )}
            </div>
            <div className="field">
              <label htmlFor={field("role")}>
                {t.editor.role}
                <input
                  maxLength={MAX.role}
                  id={field("role")}
                  value={form.role}
                  onChange={(e) => set("role", e.target.value)}
                  autoComplete="off"
                  {...invalid("role")}
                />
              </label>
              {errorFor("role")}
            </div>
          </div>

          <div className="row two">
            <label htmlFor={field("stage")}>
              {t.editor.stage}
              <select id={field("stage")} value={form.stage} onChange={(e) => set("stage", e.target.value as Stage)}>
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {t.stage[s].label}
                  </option>
                ))}
              </select>
            </label>
            {form.stage === "closed" ? (
              <label htmlFor={field("closedReason")}>
                {t.editor.whyEnded}
                <select
                  id={field("closedReason")}
                  value={form.closedReason}
                  onChange={(e) => set("closedReason", e.target.value as ClosedReason)}
                >
                  <option value="">{t.editor.notSaying}</option>
                  {CLOSED_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {t.closedReason[r]}
                    </option>
                  ))}
                </select>
              </label>
            ) : form.stage !== "wishlist" ? (
              appliedField
            ) : (
              <span />
            )}
          </div>
          {form.stage === "closed" && <div className="row two">{appliedField}</div>}

          {form.stage !== "closed" && (
            <fieldset className="next-step">
              <legend>{t.editor.nextStep}</legend>
              <div className="row step">
                <label htmlFor={field("stepWhat")}>
                  <span className="visually-hidden">{t.editor.what}</span>
                  <input
                    maxLength={MAX.step}
                    id={field("stepWhat")}
                    list={`${uid}-steps`}
                    placeholder={t.editor.whatPlaceholder}
                    value={form.stepWhat}
                    onChange={(e) => set("stepWhat", e.target.value)}
                  />
                </label>
                <div className="field">
                  <DateField
                    id={field("stepDate")}
                    label={<span className="visually-hidden">{t.editor.date}</span>}
                    value={form.stepDate}
                    onChange={(value) => set("stepDate", value)}
                    now={now}
                    invalid={invalid("stepDate")}
                  />
                  {errorFor("stepDate")}
                </div>
                <div className="field">
                  <label htmlFor={field("stepTime")}>
                    <span className="visually-hidden">{t.editor.time}</span>
                    <input
                      id={field("stepTime")}
                      inputMode="decimal"
                      autoComplete="off"
                      // room for "2:30 PM", so it gets an explanation instead of turning into 02:30
                      maxLength={10}
                      placeholder={t.date.timeFormat}
                      value={form.stepTime}
                      onChange={(e) => set("stepTime", e.target.value)}
                      onBlur={() => stepTime && set("stepTime", stepTime)}
                      {...invalid("stepTime")}
                    />
                  </label>
                  {errorFor("stepTime")}
                </div>
                {(form.stepWhat || form.stepDate || form.stepTime) && (
                  <button
                    type="button"
                    className="icon"
                    aria-label={t.editor.clearStep}
                    onClick={() => {
                      setForm((f) => ({ ...f, stepWhat: "", stepDate: "", stepTime: "" }));
                      setErrors((found) => ({ ...found, stepDate: undefined, stepTime: undefined }));
                    }}
                  >
                    <svg viewBox="0 0 20 20" aria-hidden="true">
                      <path d="m5 5 10 10M15 5 5 15" />
                    </svg>
                  </button>
                )}
              </div>
              {step && (
                <button
                  type="button"
                  className="link to-calendar"
                  title={t.editor.toCalendarHint}
                  onClick={() => {
                    const { company, role, location, contact, url } = form;
                    const card = { id: app?.id ?? newId(), company: company.trim(), role, location, contact, url };
                    download(`${step.what} - ${card.company || "applyboard"}.ics`, "text/calendar", toIcs([{ app: card, step }]));
                  }}
                >
                  {t.editor.toCalendar}
                </button>
              )}
              <datalist id={`${uid}-steps`}>
                {t.editor.steps.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </fieldset>
          )}

          <div className="row two">
            <label htmlFor={field("location")}>
              {t.editor.location}
              <input
                maxLength={MAX.location}
                id={field("location")}
                value={form.location}
                onChange={(e) => set("location", e.target.value)}
                placeholder={t.editor.locationPlaceholder}
              />
            </label>
            <label htmlFor={field("salary")}>
              {t.editor.salary}
              <input
                maxLength={MAX.salary}
                id={field("salary")}
                value={form.salary}
                onChange={(e) => set("salary", e.target.value)}
                placeholder={t.editor.salaryPlaceholder}
              />
            </label>
          </div>

          <div className="row two">
            <label htmlFor={field("source")}>
              {t.editor.source}
              <input
                maxLength={MAX.source}
                id={field("source")}
                list={`${uid}-sources`}
                value={form.source}
                onChange={(e) => set("source", e.target.value)}
              />
              <datalist id={`${uid}-sources`}>
                {allSources.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </label>
            <label htmlFor={field("contact")}>
              {t.editor.contact}
              <input
                maxLength={MAX.contact}
                id={field("contact")}
                value={form.contact}
                onChange={(e) => set("contact", e.target.value)}
                placeholder={t.editor.contactPlaceholder}
              />
            </label>
          </div>

          <div className="field">
            <label htmlFor={field("url")}>
              {t.editor.url}
              <span className="with-link">
                <input
                  id={field("url")}
                  type="url"
                  maxLength={MAX.url}
                  inputMode="url"
                  value={form.url}
                  onChange={(e) => set("url", e.target.value)}
                  placeholder="https://"
                  {...invalid("url")}
                />
                {isLink(form.url) && (
                  <a href={form.url.trim()} target="_blank" rel="noopener noreferrer">
                    {t.editor.openUrl}
                  </a>
                )}
              </span>
            </label>
            {errorFor("url")}
          </div>

          <div className="field notes">
            <label htmlFor={field("notes")}>
              {t.editor.notes}
              <textarea
                ref={notesRef}
                id={field("notes")}
                rows={4}
                maxLength={MAX.notes}
                value={form.notes}
                onChange={(e) => set("notes", e.target.value)}
                placeholder={t.editor.notesPlaceholder}
              />
            </label>
            <button type="button" className="link" onClick={stampNote}>
              {t.editor.stampNote}
            </button>
          </div>

          {app && app.history.length > 0 && (
            <div className="history">
              <h3>{t.editor.history}</h3>
              <ol>
                {app.history.map((h, i) => (
                  <li key={i}>
                    <span>{t.stage[h.stage].label}</span>
                    <time dateTime={h.date}>{formatDay(h.date)}</time>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        <footer>
          {confirm === "discard" ? (
            <span className="confirm" role="alert">
              {t.editor.confirmDiscard}
              <button type="button" className="danger" onClick={onClose}>
                {t.editor.discard}
              </button>
              <button type="button" onClick={() => setConfirm(null)}>
                {t.editor.keepEditing}
              </button>
            </span>
          ) : confirm === "delete" ? (
            <span className="confirm">
              {t.editor.confirmDelete}
              <button type="button" className="danger" onClick={onDelete}>
                {t.editor.delete}
              </button>
              <button type="button" onClick={() => setConfirm(null)}>
                {t.editor.keep}
              </button>
            </span>
          ) : (
            !isNew && (
              <button type="button" className="quiet" onClick={() => setConfirm("delete")}>
                {t.editor.delete}
              </button>
            )
          )}
          <span className="spacer" />
          {confirm !== "discard" && (
            <button type="button" onClick={onClose}>
              {t.editor.cancel}
            </button>
          )}
          <button type="submit" className="primary">
            {isNew ? t.editor.add : t.editor.save}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
