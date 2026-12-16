import { useEffect, useId, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { AI, AIS } from "../logic/ai";
import { DISTANCES, EMPTY_CRITERIA, LIMITS, type Criteria } from "../logic/jobSearch";
import { ConnectionSteps } from "./AiConnection";
import type { useJobSearch } from "./JobSearch";

export function SearchDialog({ search }: { search: ReturnType<typeof useJobSearch> }) {
  const { ai, connection } = search;
  const onClose = () => search.setOpen(false);
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const positionRef = useRef<HTMLInputElement>(null);
  const locationRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<Criteria>(search.saved?.criteria ?? EMPTY_CRITERIA);
  const [checked, setChecked] = useState(false);
  const uid = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // jsdom has no showModal; the open attribute is enough there
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    positionRef.current?.focus();
    return () => {
      if (dialog.open && typeof dialog.close === "function") dialog.close();
    };
  }, []);

  const set = <K extends keyof Criteria>(key: K, value: Criteria[K]) => setForm((f) => ({ ...f, [key]: value }));

  const noPosition = !form.position.trim();
  // working from home doesn't need a place
  const noLocation = !form.location.trim() && !form.remote;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (noPosition || noLocation) {
      setChecked(true);
      (noPosition ? positionRef : locationRef).current?.focus();
      return;
    }
    search.find({ ...form, position: form.position.trim(), location: form.location.trim(), wishes: form.wishes.trim() });
  }

  const invalid = (wrong: boolean, name: string) =>
    checked && wrong ? { "aria-invalid": true, "aria-describedby": `${uid}-${name}-error` } : {};

  return (
    <dialog
      ref={dialogRef}
      className="editor"
      aria-labelledby={`${uid}-title`}
      // in development React opens, closes and reopens the dialog, so check it's still closed
      onClose={() => !dialogRef.current?.open && onClose()}
    >
      <form onSubmit={submit} noValidate>
        <header>
          <h2 id={`${uid}-title`}>{t.jobSearch.title}</h2>
          <button type="button" className="icon" onClick={onClose} aria-label={t.editor.close}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="m5 5 10 10M15 5 5 15" />
            </svg>
          </button>
        </header>

        <div className="fields">
          <label>
            {t.jobSearch.position}
            <input
              ref={positionRef}
              value={form.position}
              maxLength={200}
              placeholder={t.jobSearch.positionExample}
              onChange={(e) => set("position", e.target.value)}
              {...invalid(noPosition, "position")}
            />
            {checked && noPosition && (
              <span className="error" id={`${uid}-position-error`}>
                {t.jobSearch.positionMissing}
              </span>
            )}
          </label>

          <div className="row two">
            <label>
              {t.jobSearch.location}
              <input
                ref={locationRef}
                value={form.location}
                maxLength={200}
                placeholder={t.jobSearch.locationExample}
                onChange={(e) => set("location", e.target.value)}
                {...invalid(noLocation, "location")}
              />
              {checked && noLocation && (
                <span className="error" id={`${uid}-location-error`}>
                  {t.jobSearch.locationMissing}
                </span>
              )}
            </label>
            <label>
              {t.jobSearch.distance}
              <select value={form.distance} onChange={(e) => set("distance", Number(e.target.value))}>
                {DISTANCES.map((km) => (
                  <option key={km} value={km}>
                    {km ? t.jobSearch.upTo(km) : t.jobSearch.onlyThere}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="check">
            <input type="checkbox" checked={form.remote} onChange={(e) => set("remote", e.target.checked)} />
            {t.jobSearch.remote}
          </label>

          <label>
            {t.jobSearch.wishes}
            <textarea
              value={form.wishes}
              maxLength={500}
              rows={3}
              placeholder={t.jobSearch.wishesExample}
              onChange={(e) => set("wishes", e.target.value)}
            />
          </label>

          <label>
            {t.jobSearch.limit}
            <select value={form.limit} onChange={(e) => set("limit", Number(e.target.value))}>
              {LIMITS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>

          <fieldset className="ai-choice">
            <legend>{t.ai.choose}</legend>
            <div className="options">
              {AIS.map((name) => (
                <label key={name}>
                  <input type="radio" name={`${uid}-ai`} checked={name === ai} onChange={() => search.choose(name)} />
                  <span className="name">{AI[name].name}</span>
                  <span className="model">{AI[name].model}</span>
                </label>
              ))}
            </div>
            <p className="hint" role="status">
              {!connection
                ? t.ai.checking
                : connection.problem === "ai-missing"
                  ? t.jobSearch.errors["ai-missing"](AI[ai])
                  : connection.problem
                    ? t.ai.notConnected(AI[ai])
                    : t.ai.ready(AI[ai])}
            </p>
            {connection?.problem && (
              <ConnectionSteps
                ai={ai}
                state={connection}
                opened={search.opened}
                onOpened={search.setOpened}
                onCheck={search.check}
              />
            )}
          </fieldset>

          <p className="hint">{t.jobSearch.about(AI[ai])}</p>
        </div>

        <footer>
          <span className="spacer" />
          <button type="button" onClick={onClose}>
            {t.editor.cancel}
          </button>
          <button type="submit" className="primary">
            {t.jobSearch.submit}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
