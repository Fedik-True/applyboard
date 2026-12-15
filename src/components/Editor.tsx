import { useEffect, useId, useRef, useState } from "react";
import { formatDay } from "../logic/dates";
import {
  CLOSED_LABEL,
  CLOSED_REASONS,
  STAGE_INFO,
  STAGES,
  type Application,
  type ClosedReason,
  type Draft,
  type Stage,
} from "../types";

export type EditorTarget = { kind: "new"; stage: Stage } | { kind: "edit"; id: string };

interface Props {
  target: EditorTarget;
  app?: Application;
  now: string;
  sources: string[];
  onClose: () => void;
  onSave: (draft: Draft) => void;
  onDelete: () => void;
}

const COMMON_SOURCES = ["LinkedIn", "Company website", "Referral", "Profesia.sk", "StartupJobs", "Job fair", "Recruiter"];
const COMMON_STEPS = [
  "Follow up",
  "Phone call",
  "Interview",
  "Technical interview",
  "Send the test task",
  "Answer the offer",
  "Apply by",
];

interface Form {
  company: string;
  role: string;
  stage: Stage;
  closedReason: ClosedReason | "";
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
    appliedOn: app?.appliedOn ?? "",
    stepWhat: app?.nextStep?.what ?? "",
    stepDate: app?.nextStep?.date ?? "",
    stepTime: app?.nextStep?.time ?? "",
    location: app?.location ?? "",
    salary: app?.salary ?? "",
    source: app?.source ?? "",
    url: app?.url ?? "",
    contact: app?.contact ?? "",
    notes: app?.notes ?? "",
  };
}

export function Editor({ target, app, now, sources, onClose, onSave, onDelete }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState<Form>(() => initial(target, app));
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const uid = useId();
  const field = (name: keyof Form) => `${uid}-${name}`;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // jsdom has no showModal; the open attribute is enough there
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    return () => {
      if (dialog.open && typeof dialog.close === "function") dialog.close();
    };
  }, []);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const found: typeof errors = {};
    if (!form.company.trim()) found.company = "Which company?";
    if (!form.role.trim()) found.role = "Which job?";
    if (form.url.trim() && !/^https?:\/\/\S+$/i.test(form.url.trim()))
      found.url = "Paste the whole address, starting with https://";
    if ((form.stepWhat.trim() || form.stepTime) && !form.stepDate) found.stepDate = "When?";
    if (Object.keys(found).length) {
      setErrors(found);
      const first = Object.keys(found)[0] as keyof Form;
      document.getElementById(field(first))?.focus();
      return;
    }
    onSave({
      company: form.company,
      role: form.role,
      stage: form.stage,
      closedReason: form.stage === "closed" ? form.closedReason || null : null,
      ...(form.appliedOn && form.stage !== "wishlist" ? { appliedOn: form.appliedOn } : {}),
      nextStep:
        form.stage !== "closed" && form.stepDate
          ? { what: form.stepWhat.trim() || "Next step", date: form.stepDate, ...(form.stepTime ? { time: form.stepTime } : {}) }
          : null,
      location: form.location.trim(),
      salary: form.salary.trim(),
      source: form.source.trim(),
      url: form.url.trim(),
      contact: form.contact.trim(),
      notes: form.notes,
    });
  }

  const isNew = target.kind === "new";
  const allSources = [...new Set([...sources, ...COMMON_SOURCES])];
  const errorFor = (name: keyof Form) =>
    errors[name] ? (
      <span className="error" id={`${field(name)}-error`}>
        {errors[name]}
      </span>
    ) : null;
  const invalid = (name: keyof Form) =>
    errors[name] ? { "aria-invalid": true, "aria-describedby": `${field(name)}-error` } : {};

  return (
    <dialog
      ref={dialogRef}
      className="editor"
      aria-labelledby={`${uid}-title`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // a click on the backdrop lands on the dialog element itself
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <form onSubmit={submit} noValidate>
        <header>
          <h2 id={`${uid}-title`}>{isNew ? "New application" : app?.company}</h2>
          <button type="button" className="icon" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="m5 5 10 10M15 5 5 15" />
            </svg>
          </button>
        </header>

        <div className="fields">
          <div className="row two">
            <div className="field">
              <label htmlFor={field("company")}>
                Company
                <input
                  id={field("company")}
                  value={form.company}
                  onChange={(e) => set("company", e.target.value)}
                  autoFocus={isNew}
                  autoComplete="off"
                  {...invalid("company")}
                />
              </label>
              {errorFor("company")}
            </div>
            <div className="field">
              <label htmlFor={field("role")}>
                Role
                <input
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
              Stage
              <select id={field("stage")} value={form.stage} onChange={(e) => set("stage", e.target.value as Stage)}>
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {STAGE_INFO[s].label}
                  </option>
                ))}
              </select>
            </label>
            {form.stage === "closed" ? (
              <label htmlFor={field("closedReason")}>
                Why it ended
                <select
                  id={field("closedReason")}
                  value={form.closedReason}
                  onChange={(e) => set("closedReason", e.target.value as ClosedReason)}
                >
                  <option value="">Not saying</option>
                  {CLOSED_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {CLOSED_LABEL[r]}
                    </option>
                  ))}
                </select>
              </label>
            ) : form.stage !== "wishlist" ? (
              <label htmlFor={field("appliedOn")}>
                Applied on
                <input
                  id={field("appliedOn")}
                  type="date"
                  value={form.appliedOn}
                  max={now}
                  onChange={(e) => set("appliedOn", e.target.value)}
                />
                {!form.appliedOn && <span className="hint">Leave empty for today</span>}
              </label>
            ) : (
              <span />
            )}
          </div>

          {form.stage !== "closed" && (
            <fieldset className="next-step">
              <legend>Next step</legend>
              <div className="row step">
                <label htmlFor={field("stepWhat")}>
                  <span className="visually-hidden">What</span>
                  <input
                    id={field("stepWhat")}
                    list={`${uid}-steps`}
                    placeholder="Interview, follow up, test task…"
                    value={form.stepWhat}
                    onChange={(e) => set("stepWhat", e.target.value)}
                  />
                </label>
                <div className="field">
                  <label htmlFor={field("stepDate")}>
                    <span className="visually-hidden">Date</span>
                    <input
                      id={field("stepDate")}
                      type="date"
                      value={form.stepDate}
                      onChange={(e) => set("stepDate", e.target.value)}
                      {...invalid("stepDate")}
                    />
                  </label>
                  {errorFor("stepDate")}
                </div>
                <label htmlFor={field("stepTime")}>
                  <span className="visually-hidden">Time (optional)</span>
                  <input
                    id={field("stepTime")}
                    type="time"
                    value={form.stepTime}
                    onChange={(e) => set("stepTime", e.target.value)}
                  />
                </label>
                {(form.stepWhat || form.stepDate || form.stepTime) && (
                  <button
                    type="button"
                    className="icon"
                    aria-label="Clear the next step"
                    onClick={() => setForm((f) => ({ ...f, stepWhat: "", stepDate: "", stepTime: "" }))}
                  >
                    <svg viewBox="0 0 20 20" aria-hidden="true">
                      <path d="m5 5 10 10M15 5 5 15" />
                    </svg>
                  </button>
                )}
              </div>
              <datalist id={`${uid}-steps`}>
                {COMMON_STEPS.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </fieldset>
          )}

          <div className="row two">
            <label htmlFor={field("location")}>
              Location
              <input
                id={field("location")}
                value={form.location}
                onChange={(e) => set("location", e.target.value)}
                placeholder="Bratislava, hybrid"
              />
            </label>
            <label htmlFor={field("salary")}>
              Salary
              <input
                id={field("salary")}
                value={form.salary}
                onChange={(e) => set("salary", e.target.value)}
                placeholder="As listed, or what you asked for"
              />
            </label>
          </div>

          <div className="row two">
            <label htmlFor={field("source")}>
              Found it on
              <input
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
              Contact
              <input
                id={field("contact")}
                value={form.contact}
                onChange={(e) => set("contact", e.target.value)}
                placeholder="Name, email or phone"
              />
            </label>
          </div>

          <div className="field">
            <label htmlFor={field("url")}>
              Job posting
              <span className="with-link">
                <input
                  id={field("url")}
                  type="url"
                  inputMode="url"
                  value={form.url}
                  onChange={(e) => set("url", e.target.value)}
                  placeholder="https://"
                  {...invalid("url")}
                />
                {/^https?:\/\/\S+$/i.test(form.url.trim()) && (
                  <a href={form.url.trim()} target="_blank" rel="noopener noreferrer">
                    Open
                  </a>
                )}
              </span>
            </label>
            {errorFor("url")}
          </div>

          <label htmlFor={field("notes")}>
            Notes
            <textarea
              id={field("notes")}
              rows={4}
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              placeholder="Who you talked to, what they asked, what to prepare"
            />
          </label>

          {app && app.history.length > 0 && (
            <div className="history">
              <h3>History</h3>
              <ol>
                {app.history.map((h, i) => (
                  <li key={i}>
                    <span>{STAGE_INFO[h.stage].label}</span>
                    <time dateTime={h.date}>{formatDay(h.date, now)}</time>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        <footer>
          {!isNew &&
            (confirmDelete ? (
              <span className="confirm">
                Delete it?
                <button type="button" className="danger" onClick={onDelete}>
                  Delete
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)}>
                  Keep
                </button>
              </span>
            ) : (
              <button type="button" className="quiet" onClick={() => setConfirmDelete(true)}>
                Delete
              </button>
            ))}
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary">
            {isNew ? "Add" : "Save"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
