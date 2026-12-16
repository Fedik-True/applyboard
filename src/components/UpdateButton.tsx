import { useI18n } from "../i18n";
import type { UpdateState } from "../logic/update";

/** Only there when there's something to install. */
export function UpdateButton({ update, onInstall }: { update: UpdateState | null; onInstall: () => void }) {
  const { t } = useI18n();
  if (!update || update.state === "none") return null;
  const { state, next = "", percent = 0 } = update;
  const busy = state === "downloading" || state === "installing";
  const text =
    state === "downloading"
      ? t.update.downloading(percent)
      : state === "installing"
        ? t.update.installing
        : state === "ready"
          ? t.update.restart
          : t.update.button;
  return (
    <button
      type="button"
      className="update"
      disabled={busy}
      title={state === "failed" ? t.update.failed : state === "ready" ? t.update.waiting : t.update.about(next)}
      onClick={onInstall}
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d="M10 3v9M6 8.5l4 4 4-4M4 16.5h12" />
      </svg>
      <span role="status">{text}</span>
      {state === "failed" && <span className="visually-hidden">{t.update.failed}</span>}
    </button>
  );
}
