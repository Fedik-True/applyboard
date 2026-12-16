import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { clockTime, formatDay, today } from "../logic/dates";
import { AI, loadAi, saveAi, type AiName } from "../logic/ai";
import { aiState, helperAvailable, openLogin, runSearch, type AiState } from "../logic/helper";
import { newId } from "../logic/io";
import {
  loadSearch,
  newOffers,
  offerKey,
  saveSearch,
  searchKey,
  toDraft,
  type Criteria,
  type PortalReport,
  type SavedSearch,
  type SearchError,
  type SearchPhase,
} from "../logic/jobSearch";
import type { Application, Draft } from "../types";
import { ConnectionDialog, type Opened } from "./AiConnection";
import { SearchDialog } from "./SearchDialog";

interface Progress {
  phase: SearchPhase;
  ads: number;
  portals: number;
  read: number;
}

type Cards = { id: string; draft: Draft }[];

/** Problems that signing in to the assistant solves. */
const CONNECTION: SearchError[] = ["ai-missing", "signed-out", "no-subscription"];

const START: Progress = { phase: "plan", ads: 0, portals: 0, read: 0 };

/**
 * Everything about the job search that has to outlive the strip on the board: a search takes a minute
 * or two, and looking at the stats in the meantime mustn't stop it.
 */
export function useJobSearch(
  apps: Application[],
  onFound: (cards: Cards, undo: () => void) => void,
  /** Right after signing in to an account: the moment to check that the assistant is signed in too. */
  { account = null, checkAi = false }: { account?: string | null; checkAi?: boolean } = {},
) {
  const { t, lang } = useI18n();
  const key = searchKey(account);
  const [available, setAvailable] = useState(false);
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<SavedSearch | null>(() => loadSearch(key));
  const [ai, setAi] = useState<AiName>(loadAi);
  /** Null while it's being found out. */
  const [connection, setConnection] = useState<AiState | null>(null);
  const [opened, setOpened] = useState<Opened>(null);
  const chosen = useRef(ai);
  /** A terminal opens by itself once; going back and forth between the choices mustn't fill the screen with them. */
  const terminals = useRef(new Set<AiName>());
  const [connecting, setConnecting] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<SearchError | null>(null);
  const running = useRef<AbortController | null>(null);
  // the board may change during the search; what counts is how it looks when the offers arrive
  const latest = useRef({ apps, onFound, t });
  latest.current = { apps, onFound, t };

  useEffect(() => {
    let current = true;
    void (async () => {
      const yes = await helperAvailable();
      if (!current) return;
      setAvailable(yes);
      const state = yes && account ? await aiState(chosen.current) : null;
      if (!current || !state) return;
      setConnection(state);
      if (state.problem && checkAi) setConnecting(true);
    })();
    return () => {
      current = false;
      running.current?.abort();
      running.current = null;
    };
    // only once, at the start; an account change starts the whole board anew
  }, []);

  const check = useCallback(async () => {
    const name = chosen.current;
    const state = await aiState(name);
    // another one may have been chosen in the meantime
    if (name !== chosen.current) return null;
    setConnection(state);
    return state;
  }, []);

  /** Choosing one that isn't signed in opens a terminal with the sign-in right away. */
  async function choose(name: AiName) {
    if (name === chosen.current) return;
    chosen.current = name;
    saveAi(name);
    setAi(name);
    setConnection(null);
    setOpened(null);
    setError((e) => (e && (CONNECTION.includes(e) || e === "limit" || e === "ai-failed") ? null : e));
    const state = await check();
    if (state?.problem !== "signed-out" || terminals.current.has(name)) return;
    terminals.current.add(name);
    const success = await openLogin(name);
    if (name === chosen.current) setOpened(success);
  }

  const remember = (search: SavedSearch) => setSaved(saveSearch(search, key));

  function start(search: SavedSearch) {
    if (running.current) return;
    const controller = new AbortController();
    running.current = controller;
    remember(search);
    setOpen(false);
    setError(null);
    setProgress(START);

    const board = latest.current.apps;
    const request = {
      ai: chosen.current,
      criteria: search.criteria,
      lang,
      plan: search.plan,
      skip: [...new Set([...search.skip, ...board.map((a) => offerKey(a.url))])].filter(Boolean),
      board: board.map(({ company, role }) => ({ company, role })),
    };
    void runSearch(request, controller.signal, (event) => {
      if (running.current !== controller) return;
      if (event.type === "phase") {
        setProgress((p) => ({
          ...(p ?? START),
          phase: event.phase,
          ads: event.ads ?? 0,
          portals: event.portals ?? p?.portals ?? 0,
        }));
      } else if (event.type === "portal") {
        setProgress((p) => p && { ...p, read: p.read + 1 });
      } else {
        running.current = null;
        setProgress(null);
        if (event.type === "error") {
          if (CONNECTION.includes(event.error)) void check();
          return setError(event.error);
        }
        const cards = newOffers(event.offers, latest.current.apps).map((offer) => ({
          id: newId(),
          draft: toDraft(offer, latest.current.t),
        }));
        const skip = [...new Set([...search.skip, ...event.rejected, ...event.offers.map((o) => offerKey(o.url))])];
        const last = { at: new Date().toISOString(), added: cards.length, portals: event.portals };
        const result: SavedSearch = { criteria: search.criteria, plan: event.plan, skip, last };
        remember(result);
        const keys = new Set(cards.map(({ draft }) => offerKey(draft.url ?? "")));
        // taken back by mistake or in doubt: the next refresh may offer them again
        latest.current.onFound(cards, () =>
          remember({ ...result, skip: skip.filter((key) => !keys.has(key)), last: { ...last, added: 0 } }),
        );
      }
    });
  }

  return {
    available,
    open,
    saved,
    progress,
    error,
    setOpen: (yes: boolean) => {
      setOpen(yes);
      if (yes) void check();
    },
    /** What another device saved, or what was searched for before signing in. */
    setSaved,
    ai,
    choose: (name: AiName) => void choose(name),
    connection,
    opened,
    setOpened,
    connecting,
    // without an answer there's nothing to show: the helper is gone
    connect: () => void check().then((state) => setConnecting(state !== null)),
    check,
    connected: () => {
      setConnecting(false);
      setError((e) => (e && CONNECTION.includes(e) ? null : e));
    },
    /** A new search starts over: ads turned down for the last one may fit this one. */
    find: (criteria: Criteria) => {
      const same = (["position", "location", "distance"] as const).every((key) => saved?.criteria[key] === criteria[key]);
      start({ criteria, plan: same ? (saved?.plan ?? null) : null, skip: [], last: null });
    },
    // another tab may have searched since
    refresh: () => {
      const search = loadSearch(key) ?? saved;
      if (search) start(search);
    },
    cancel: () => {
      running.current?.abort();
      running.current = null;
      setProgress(null);
    },
  };
}

export function JobSearchBar({ search }: { search: ReturnType<typeof useJobSearch> }) {
  const { t } = useI18n();
  const { saved, progress, error } = search;
  if (!search.available) return null;
  const ai = AI[search.ai];
  const criteria = saved?.criteria;
  const last = saved?.last;
  const disconnected = (error && CONNECTION.includes(error)) || (!error && search.connection?.problem);

  return (
    <section className="jobsearch" aria-label={t.jobSearch.title}>
      <div className="jobsearch-bar">
        <button type="button" onClick={() => search.setOpen(true)} disabled={!!progress}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="9" cy="9" r="5.5" />
            <path d="m13.2 13.2 3.8 3.8" />
          </svg>
          {t.jobSearch.find}
        </button>
        <button
          type="button"
          onClick={search.refresh}
          disabled={!saved || !!progress}
          title={saved ? undefined : t.jobSearch.refreshHint}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M16 10a6 6 0 1 1-1.8-4.3L16 7.5M16 3.5v4h-4" />
          </svg>
          {t.jobSearch.refresh}
        </button>
        {progress ? (
          <div className="jobsearch-progress">
            <p>
              <span role="status">{t.jobSearch.phase[progress.phase](ai, progress.ads)}</span>
              {progress.phase === "portals" && (
                <span className="count"> {t.jobSearch.ofPortals(progress.read, progress.portals)}</span>
              )}
            </p>
            <button type="button" className="link" onClick={search.cancel}>
              {t.jobSearch.cancel}
            </button>
          </div>
        ) : (
          <p className="jobsearch-summary">
            {criteria ? (
              <>
                <strong>{criteria.position}</strong>
                {criteria.location && ` · ${criteria.location}${criteria.distance ? ` + ${criteria.distance} km` : ""}`}
                {criteria.remote && ` · ${t.jobSearch.remoteShort}`}
              </>
            ) : (
              t.jobSearch.intro(ai)
            )}
          </p>
        )}
      </div>
      {error && !progress && (
        <p className="jobsearch-error" role="alert">
          {t.jobSearch.errors[error](ai)}
          {disconnected && <ConnectButton ai={search.ai} onClick={search.connect} />}
        </p>
      )}
      {!error && disconnected && !progress && (
        <p className="jobsearch-error">
          {t.ai.notConnected(ai)}
          <ConnectButton ai={search.ai} onClick={search.connect} />
        </p>
      )}
      {last && !progress && !error && <LastSearch at={last.at} added={last.added} portals={last.portals} />}
    </section>
  );
}

function ConnectButton({ ai, onClick }: { ai: AiName; onClick: () => void }) {
  const { t } = useI18n();
  return (
    <button type="button" className="link" onClick={onClick}>
      {t.ai.connect(AI[ai])}
    </button>
  );
}

function LastSearch({ at, added, portals }: { at: string; added: number; portals: PortalReport[] }) {
  const { t } = useI18n();
  const when = new Date(at);
  const read = portals.filter((p) => p.status === "ok").sort((a, b) => b.ads - a.ads);
  const missed = portals.filter((p) => p.status === "unavailable" || p.status === "robots");
  return (
    <details className="jobsearch-last">
      <summary>
        {t.jobSearch.last(`${formatDay(today(when))} ${clockTime(when)}`)} {t.jobSearch.added(added)}
      </summary>
      <p>
        <strong>{t.jobSearch.sitesRead(read.length)}</strong> {read.map((p) => `${p.name} (${p.ads})`).join(", ")}
      </p>
      {missed.length > 0 && (
        <p>
          <strong>{t.jobSearch.sitesMissed(missed.length)}</strong> {missed.map((p) => p.name).join(", ")}
        </p>
      )}
      {portals.some((p) => p.status === "far") && <p>{t.jobSearch.sitesFar}</p>}
    </details>
  );
}

export function JobSearchDialog({ search }: { search: ReturnType<typeof useJobSearch> }) {
  if (search.connecting && search.connection) {
    return (
      <ConnectionDialog
        ai={search.ai}
        state={search.connection}
        opened={search.opened}
        onOpened={search.setOpened}
        onCheck={search.check}
        onClose={search.connected}
      />
    );
  }
  return search.open ? <SearchDialog search={search} /> : null;
}
