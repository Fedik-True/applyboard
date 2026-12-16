import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AccountButton, AccountDialog } from "./components/AccountDialog";
import { BoardView } from "./components/BoardView";
import { Editor, type EditorTarget } from "./components/Editor";
import { DataMenu } from "./components/DataMenu";
import { JobSearchBar, JobSearchDialog, useJobSearch } from "./components/JobSearch";
import { LanguageSwitch } from "./components/LanguageSwitch";
import { StatsView } from "./components/StatsView";
import { ThemeSwitch } from "./components/ThemeSwitch";
import { UpdateButton } from "./components/UpdateButton";
import { UpNext } from "./components/UpNext";
import { useI18n } from "./i18n";
import { upNext } from "./logic/attention";
import { cardsWithoutAccount, decline, declined, moveToAccount, useAccount, useSync, type Account } from "./logic/account";
import { matches, own } from "./logic/board";
import { today } from "./logic/dates";
import { download } from "./logic/download";
import { demoApps } from "./demo";
import { isDesktop } from "./logic/helper";
import { recall, remember } from "./logic/remember";
import { accountsAvailable } from "./logic/server";
import { useBoard } from "./logic/storage";
import { useUpdate } from "./logic/update";
import type { Application, Stage } from "./types";

type View = "board" | "stats";

/** A short message at the bottom; the ones about a one-click change can take it back. */
interface Notice {
  id: number;
  text: string;
  undo?: () => void;
}

/** The date changes at midnight even if the tab stays open. */
function useToday(): string {
  const [day, setDay] = useState(() => today());
  useEffect(() => {
    const update = () => setDay(today());
    const timer = window.setInterval(update, 60_000);
    // timers sleep in background tabs and on a closed laptop, so check on coming back too
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return day;
}

export default function App() {
  const account = useAccount();
  // another person's board is another board: nothing on the screen may carry over
  return <Workspace key={account.user?.id ?? "nobody"} account={account} />;
}

/** The desktop app offers an account on its first start; on the web it would only be in the way. */
const WELCOMED = "applyboard:welcomed";

function Workspace({ account }: { account: Account }) {
  const { t, lang } = useI18n();
  const now = useToday();
  const user = account.user;
  const { state, dispatch, saved, unreadable } = useBoard(now, lang, user?.id);
  const [view, setView] = useState<View>("board");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<EditorTarget | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [hideUnreadable, setHideUnreadable] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const notify = (text: string, undo?: () => void) => setNotice({ id: Date.now(), text, undo });
  /** For buttons that change a card with one click: says what happened and offers to put it back. */
  const undoable = (app: Application, text: string) => notify(text, () => dispatch({ type: "restore", app }));

  /** Swaps the whole board, and keeps the old one at hand in case it was the wrong file. */
  const replaceBoard = (imported: Application[], demo: boolean) => {
    const apps = user ? own(imported) : imported;
    const before = { apps: state.apps, demo: state.demo };
    dispatch({ type: "replace", apps, demo });
    notify(t.app.imported(apps.length), () => dispatch({ type: "replace", ...before }));
  };

  const jobSearch = useJobSearch(
    state.apps,
    (cards, forget) => {
      if (!cards.length) return notify(t.jobSearch.nothingNotice);
      dispatch({ type: "addMany", cards, today: now });
      notify(t.jobSearch.foundNotice(cards.length), () => {
        dispatch({ type: "removeMany", ids: cards.map((card) => card.id) });
        forget();
      });
    },
    { account: user?.id, checkAi: account.fresh },
  );

  const sync = useSync(user, { state, dispatch }, jobSearch.saved, jobSearch.setSaved, now, t);
  const [showAccount, setShowAccount] = useState(() => accountsAvailable && isDesktop() && !user && recall(WELCOMED) === null);
  const [earlier, setEarlier] = useState(() => (user && !declined(user.id) ? cardsWithoutAccount(now) : []));

  const visible = useMemo(() => state.apps.filter((a) => matches(a, query)), [state.apps, query]);
  const attention = useMemo(() => upNext(state.apps, now, t), [state.apps, now, t]);
  const sources = useMemo(
    () => [...new Set(state.apps.map((a) => a.source.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, lang)),
    [state.apps, lang],
  );

  const open = useCallback((id: string) => setEditing({ kind: "edit", id }), []);
  const addTo = useCallback((stage: Stage) => setEditing({ kind: "new", stage }), []);

  const dialogOpen = jobSearch.open || jobSearch.connecting || showAccount;
  const { update, install } = useUpdate(Boolean(editing || dialogOpen || jobSearch.progress));

  // n: new application, /: search. Not while typing somewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || editing || dialogOpen) return;
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "n") {
        e.preventDefault();
        addTo("wishlist");
      } else if (e.key === "/") {
        e.preventDefault();
        // the search box only exists on the board, so it has to be there before it can get the focus
        flushSync(() => setView("board"));
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [addTo, editing, dialogOpen]);

  const editingApp = editing?.kind === "edit" ? state.apps.find((a) => a.id === editing.id) : undefined;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <svg viewBox="0 0 24 24" aria-hidden="true" className="logo">
            <rect className="bar" x="0" y="0" width="6" height="24" />
            <rect className="bar" x="9" y="0" width="6" height="16" />
            <rect className="bar hot" x="18" y="0" width="6" height="9" />
          </svg>
          <h1>applyboard</h1>
        </div>

        <nav className="tabs" aria-label={t.app.view}>
          <button type="button" aria-pressed={view === "board"} onClick={() => setView("board")}>
            {t.app.board}
          </button>
          <button type="button" aria-pressed={view === "stats"} onClick={() => setView("stats")}>
            {t.app.stats}
          </button>
        </nav>

        <div className="actions">
          <LanguageSwitch />
          <ThemeSwitch />
          {view === "board" && (
            <label className="search">
              <span className="visually-hidden">{t.app.searchLabel}</span>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="9" cy="9" r="5.5" />
                <path d="m13.2 13.2 3.8 3.8" />
              </svg>
              <input
                ref={searchRef}
                type="search"
                placeholder={t.app.search}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setQuery("")}
              />
            </label>
          )}
          <DataMenu
            apps={state.apps}
            now={now}
            onImport={(apps) => replaceBoard(apps, false)}
            onExampleData={user ? undefined : () => replaceBoard(demoApps(now, lang), true)}
            deleteNote={user ? t.account.deleteEverywhere : undefined}
            onClear={() => dispatch({ type: "replace", apps: [], demo: false })}
            onNotice={notify}
          />
          <UpdateButton update={update} onInstall={install} />
          {accountsAvailable && <AccountButton account={account} sync={sync} onClick={() => setShowAccount(true)} />}
          <button type="button" className="primary" onClick={() => addTo("wishlist")} aria-keyshortcuts="n">
            <span aria-hidden="true">+</span> {t.app.add}
          </button>
        </div>
      </header>

      {!saved && (
        <div className="banner" role="alert">
          <p>
            <strong>{t.app.notSavedTitle}</strong> {t.app.notSavedText}
          </p>
        </div>
      )}

      {unreadable !== null && !hideUnreadable && (
        <div className="banner" role="alert">
          <p>
            <strong>{t.app.unreadableTitle}</strong> {t.app.unreadableText}
          </p>
          <div className="banner-actions">
            <button
              type="button"
              className="primary"
              onClick={() => download("applyboard-unreadable.json", "application/json", unreadable)}
            >
              {t.app.downloadCopy}
            </button>
            <button type="button" onClick={() => setHideUnreadable(true)}>
              {t.app.dismiss}
            </button>
          </div>
        </div>
      )}

      {user && earlier.length > 0 && (
        <div className="banner" role="note">
          <p>
            <strong>{t.account.adoptTitle(earlier.length)}</strong> {t.account.adoptText}
          </p>
          <div className="banner-actions">
            <button
              type="button"
              className="primary"
              onClick={() => {
                // the account's board is saved before the copy without an account goes away
                flushSync(() => dispatch({ type: "adopt", apps: earlier }));
                jobSearch.setSaved(moveToAccount(user.id, earlier));
                notify(t.account.adopted(earlier.length));
                setEarlier([]);
              }}
            >
              {t.account.adopt}
            </button>
            <button
              type="button"
              onClick={() => {
                decline(user.id);
                setEarlier([]);
              }}
            >
              {t.account.adoptLater}
            </button>
          </div>
        </div>
      )}

      {state.demo && (
        <div className="banner" role="note">
          <p>
            <strong>{t.app.demoTitle}</strong> {t.app.demoText}
          </p>
          <div className="banner-actions">
            <button type="button" className="primary" onClick={() => dispatch({ type: "clearExamples" })}>
              {t.app.startOwn}
            </button>
            <button type="button" onClick={() => dispatch({ type: "keepExamples" })}>
              {t.app.keepExamples}
            </button>
          </div>
        </div>
      )}

      <main>
        {view === "board" ? (
          <>
            <JobSearchBar search={jobSearch} />
            <UpNext
              items={attention}
              onOpen={open}
              onFollowedUp={(app) => {
                dispatch({ type: "followedUp", id: app.id, today: now });
                undoable(app, t.upNext.followedUpNotice(app.company));
              }}
              onNoReply={(app) => {
                dispatch({ type: "update", id: app.id, patch: { stage: "closed", closedReason: "no-reply" }, today: now });
                undoable(app, t.upNext.closedNotice(app.company));
              }}
              onDone={(app) => {
                dispatch({ type: "stepDone", id: app.id, today: now });
                undoable(app, t.upNext.doneNotice(app.company, app.nextStep?.what ?? ""));
              }}
            />
            {query.trim() && (
              <p className="search-result" role="status">
                {visible.length === 0
                  ? t.app.nothingMatches(query.trim())
                  : t.app.matches(visible.length, state.apps.length, query.trim())}{" "}
                <button type="button" className="link" onClick={() => setQuery("")}>
                  {t.app.clearSearch}
                </button>
              </p>
            )}
            <BoardView
              apps={state.apps}
              visible={visible}
              now={now}
              onOpen={open}
              onAdd={addTo}
              onMove={(id, stage, beforeId) => {
                dispatch({ type: "move", id, stage, beforeId, today: now });
                // an older Undo would put the card back as it was before this move
                setNotice(null);
              }}
            />
          </>
        ) : (
          <StatsView apps={state.apps} now={now} />
        )}
      </main>

      <footer className="footer">
        {user ? t.app.footerAccount : t.app.footer}
        {update && ` ${t.update.version(update.version)}.`}
      </footer>

      {editing && (
        <Editor
          target={editing}
          app={editingApp}
          apps={state.apps}
          now={now}
          sources={sources}
          onClose={() => setEditing(null)}
          onSave={(draft) => {
            // deleted in another tab in the meantime: add it again rather than lose what was typed
            if (editing.kind === "new" || !editingApp) dispatch({ type: "add", draft, today: now });
            else dispatch({ type: "update", id: editing.id, patch: draft, today: now });
            setEditing(null);
            setNotice(null);
          }}
          onDelete={() => {
            if (editing.kind === "edit") dispatch({ type: "remove", id: editing.id });
            setEditing(null);
            setNotice(null);
          }}
        />
      )}

      {showAccount ? (
        <AccountDialog
          account={account}
          sync={sync}
          onClose={() => {
            remember(WELCOMED, "1");
            setShowAccount(false);
          }}
          onNotice={notify}
        />
      ) : (
        <JobSearchDialog search={jobSearch} />
      )}

      <div className="toasts" aria-live="polite">
        {state.deleted && (
          <Toast key={state.deleted.app.id} onTimeout={() => dispatch({ type: "dismissUndo" })}>
            {t.app.deleted(state.deleted.app.company)}
            <button type="button" className="link" onClick={() => dispatch({ type: "undoRemove" })}>
              {t.app.undo}
            </button>
          </Toast>
        )}
        {notice && (
          <Toast key={notice.id} onTimeout={() => setNotice(null)}>
            {notice.text}
            {notice.undo && (
              <button
                type="button"
                className="link"
                onClick={() => {
                  notice.undo?.();
                  setNotice(null);
                }}
              >
                {t.app.undo}
              </button>
            )}
          </Toast>
        )}
      </div>
    </div>
  );
}

function Toast({ children, onTimeout }: { children: React.ReactNode; onTimeout: () => void }) {
  const callback = useRef(onTimeout);
  callback.current = onTimeout;
  useEffect(() => {
    const timer = window.setTimeout(() => callback.current(), 8000);
    return () => window.clearTimeout(timer);
  }, []);
  return <div className="toast">{children}</div>;
}
