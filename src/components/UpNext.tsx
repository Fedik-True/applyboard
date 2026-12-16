import { useState } from "react";
import { useI18n } from "../i18n";
import { FOLLOW_UP_AFTER, type UpNextItem } from "../logic/attention";
import type { Application } from "../types";

interface Props {
  items: UpNextItem[];
  onOpen: (id: string) => void;
  onFollowedUp: (app: Application) => void;
  onNoReply: (app: Application) => void;
  onDone: (app: Application) => void;
}

const SHOWN = 4;

export function UpNext({ items, onOpen, onFollowedUp, onNoReply, onDone }: Props) {
  const { t } = useI18n();
  const [all, setAll] = useState(false);
  const list = all ? items : items.slice(0, SHOWN);

  return (
    <section className="upnext" aria-labelledby="upnext-heading">
      <h2 id="upnext-heading">
        {t.upNext.title} {items.length > 0 && <span className="count">{items.length}</span>}
      </h2>
      {items.length === 0 ? (
        <p className="calm">{t.upNext.calm(FOLLOW_UP_AFTER)}</p>
      ) : (
        <ul>
          {list.map(({ app, attention }) => (
            <li key={app.id} data-kind={attention.kind}>
              <button type="button" className="upnext-open" onClick={() => onOpen(app.id)}>
                <span className="mark" aria-hidden="true" />
                <span className="when">{attention.label}</span>
                <span className="who">
                  <strong>{app.company}</strong>
                  {attention.what ? ` · ${attention.what}` : ` · ${app.role}`}
                </span>
              </button>
              {(attention.kind === "overdue" || attention.kind === "today") && (
                <button type="button" className="small" onClick={() => onDone(app)} title={t.upNext.doneHint}>
                  {t.upNext.done}
                </button>
              )}
              {attention.kind === "follow-up" && (
                <button
                  type="button"
                  className="small"
                  onClick={() => onFollowedUp(app)}
                  title={t.upNext.followedUpHint(FOLLOW_UP_AFTER)}
                >
                  {t.upNext.followedUp}
                </button>
              )}
              {attention.kind === "stale" && (
                <span className="stale-actions">
                  <button type="button" className="small" onClick={() => onFollowedUp(app)}>
                    {t.upNext.followedUp}
                  </button>
                  <button type="button" className="small" onClick={() => onNoReply(app)}>
                    {t.upNext.closeNoReply}
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {items.length > SHOWN && (
        <button type="button" className="link more" onClick={() => setAll(!all)} aria-expanded={all}>
          {all ? t.upNext.showFewer : t.upNext.showAll(items.length)}
        </button>
      )}
    </section>
  );
}
