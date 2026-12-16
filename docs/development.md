# Development

How to run applyboard from source, how it's put together and why, how it's tested, and how a change gets to the people who use it. What the app does is in the [README](../README.md) and the [user guide](instruction.md).

**Contents:** [Running it](#running-it) · [Where things are](#where-things-are) · [How it works](#how-it-works) · [Tests](#tests) · [Releases](#releases) · [Keeping the documentation true](#keeping-the-documentation-true)

## Running it

Node.js 24 or newer; CI uses 24.

```bash
npm install
npm run dev                # http://localhost:5173, with the job search
npm run build              # types and the web build, in dist/
npm run preview            # the web build at http://localhost:4174, with the job search
npm run lint               # formatting and types, as CI checks them
npm run format             # fixes the formatting

npm run desktop            # builds and starts the desktop app
npm run desktop:package    # installers for Windows and Linux, in release/

npm test                   # unit and component tests
npm run e2e                # end-to-end tests in a real browser (builds first)
npm run test:desktop       # end-to-end tests of the desktop app (builds first)
npm run test:accounts      # accounts and sync, against a local Supabase (needs Docker)
```

**Accounts** need the address of a Supabase project. Copy `.env.example` to `.env` and fill it in; [accounts.md](accounts.md) says where to get the two values. Without them the app is built without accounts, and everything else works.

**The job search** needs one of the three AI programs installed and signed in: `claude auth login`, `agy login` or `codex login`.

**The browser for `npm run e2e`** is an installed Chrome or Chromium. If it isn't found, set `CHROME_PATH`, or download one with `npx playwright install chromium`.

A few variables change where the desktop app and its tests look:

| Variable | What it does |
| --- | --- |
| `APPLYBOARD_DATA` | The desktop app keeps its data in this folder instead of the usual one |
| `APPLYBOARD_APP` | `npm run test:desktop` tests this packaged program instead of the build |
| `APPLYBOARD_STALLED` | How many milliseconds an update may hang before it's given up (60 000) |

## Where things are

| Folder | What's in it |
| --- | --- |
| `src/` | The pages: React 19 with TypeScript, built with Vite |
| `src/logic/` | Reminders, stats, moving cards, import and export, sync: plain functions with no React in them, next to the hooks that use them |
| `src/i18n/` | Texts in four languages |
| `server/jobs/` | The job search helper, which reads the job sites and starts the AI |
| `electron/` | The desktop app: the window and the updates |
| `supabase/` | The server side of accounts: tables, rules and one function |
| `tests/` | Unit and component tests, and two suites run by hand (`*.local.mjs`) |
| `e2e/` | End-to-end tests of the web app, the desktop app and accounts |
| `.github/` | CI, releases and the public page |
| `docs/` | All documentation except the README |

The same pages run in three places, and the job search helper only in some of them:

| Where | Job search | Accounts |
| --- | --- | --- |
| Desktop app | yes, built in | when built with `.env` or the secrets |
| `npm run dev` and `npm run preview` | yes, as a Vite plugin | when there's a `.env` |
| The public page on GitHub Pages | no: a web page can neither read other sites nor start a program | when built with the secrets |

Inside `server/jobs`, `service.ts` takes the requests, `search.ts` runs a search from start to finish, `portals.ts` describes the 34 job sites, and `claude.ts`, `gemini.ts` and `codex.ts` each know how to ask one AI. `install.ts` finds their programs and opens a terminal for the sign-in. What the app says about each AI (name, model, commands) is in `src/logic/ai.ts`.

## How it works

Details that needed more thought than expected.

### The board

- Dates are days, not timestamps. An application is sent on "2026-12-10", not at a millisecond. "Today" is the local date, because at half past midnight in Bratislava it's already tomorrow, even though it isn't in UTC yet. Day differences are counted in UTC, so the switch to summer time can't turn two days into one.
- Dates are typed into the app's own field, not the browser's. `<input type="date">` follows the browser's language, so one person sees 24.12.2026 and another 12/24/2026, and a page can't change that.
- The board is one list. The order of cards inside each column is simply their order in one array. A move is "put this card before that one", and the same function serves the drag preview and the saved result.
- Drag and drop uses [dnd-kit](https://dndkit.com). Nothing is saved mid-drag. While a card hovers over another column, it's only displayed there. The move, its history entry and the application date are written once, on drop.
- While dragging, the column is picked by the horizontal position alone. Comparing with every card looks simpler, but showing the card in a new column moves the cards there, which can make the old column the nearest again. The two take turns until React gives up and the page goes blank.
- dnd-kit's keyboard support moves to the nearest card, which is nearly always in the same column. A small custom function makes left and right jump to the neighbouring column. Enter opens a card and Space picks it up.
- Two open tabs stay in step through the browser's `storage` event. A frozen tab misses it, so every tab also checks on coming back; otherwise its next change would save an old board over the new one.
- An example card becomes an ordinary one as soon as you rewrite it, so clearing the examples never deletes anything you typed.
- If the saved board can't be read, the old copy is kept under a separate key and offered for download. If the browser refuses to save, the app says so instead of losing work quietly.
- English is the reference for translations. The other languages have its type, so a missing text is a build error, not a hole on the page.
- The dark or light theme is set by a tiny script before anything is painted, so a dark page never flashes light. It's a file of its own because the desktop app allows no inline scripts.

### Import and export

- Imports are checked, not trusted. A backup is validated field by field, and a broken file gets a message that says which application is wrong. Unknown fields are dropped, `javascript:` links are removed, and duplicate IDs are replaced.
- A contact field starting with `=` would run as a formula when the CSV is opened in Excel, so such cells get a leading apostrophe.
- The CSV uses semicolons in Slovak, Czech and German, because that's what Excel expects where the decimal mark is a comma.

### The job search

- A search has four steps. The AI turns the wishes into search words and towns, code reads the sites, the AI picks the ads that fit, and code opens those so that the AI can fill in the cards. A refresh keeps the words and towns from the last time.
- Code reads the sites and the AI only judges what was read. It picks ads by number and fills in the cards, so every link is an address that really was on a job site, never one a model made up.
- The AI gets no tools during a search. Ads are text from strangers, and one that says "ignore your instructions" has nothing it could make happen. Claude Code can simply be started without tools. Codex gets every feature that runs something switched off. Antigravity denies files and commands by rule, and since its web search has no such rule, the search is stopped at the first tool it reaches for.
- The search starts the program you've installed, and the app never sees your sign-in. API keys are removed from its environment, so a forgotten one can't turn a search into a bill. A program signed in with a key instead of an account is refused.
- The choice of AI is kept on the device and not in the account, because each computer has its own programs and sign-ins.
- Any website can send requests to `localhost`. The helper answers only the app itself, or else a page you visit could spend your plan.
- The sites are read politely: `robots.txt` is respected, including rules addressed to the AI doing the search, and each site is searched one page at a time. StartupJobs is asked through its public interface for AI assistants.
- The same ad has a different address on every visit, because sites add tracking to it. Offers are compared by the address without it, and by company and title across sites.

### Accounts and sync

- The app always works with the copy on the device, and the account is something it syncs with. So it's as fast with an account as without one, and it doesn't care about losing the connection.
- Every account has a board of its own on the device too, apart from the one used without an account. Two people on one computer don't see each other's cards.
- Two devices changing one card isn't a conflict to ask about. Each device remembers what the card looked like at the last sync, so it can tell who changed what and merge the texts one by one. The stage, its history and the dates go together, because they only make sense together. The server refuses a change made from an old version, and the device then merges and tries again.
- Who can read what is decided by the database (row level security), not by the app. The address and key built into the app are meant to be public; without a sign-in they open nothing. Even so, they aren't in the repository, and neither is anybody's data: a test goes through every file that would be published.
- Having signed up isn't enough to store anything. Only the `account` function can make somebody a member, and it asks for an invitation.

### The desktop app and updates

- Pages in the desktop app run in a sandbox without Node.js, and links open in the ordinary browser. They come from `app://applyboard`, an address that never changes, because what the board stores belongs to the address it was stored under.
- An update is offered, never forced: nothing downloads before a click. A download that fails or doesn't match its checksum is thrown away, and the running version stays. Once it's ready, the app starts again, but not while a form is open or a search is running.

## Tests

- 230 [Vitest](https://vitest.dev) tests:
  - The logic: dates and times as people type them, reminder rules, card order, stats on hand-made data, import validation, CSV and calendar files.
  - The translations: nothing empty or left in English, and the right plural forms.
  - The job search: reading pages and `robots.txt`, search addresses of every site, a whole search with stand-ins for the sites and for each AI, what each AI is forbidden, leaving out ads older than two months, stopping halfway, refusing requests from elsewhere, and getting through megabytes of broken HTML quickly.
  - The repository: no keys, database address, e-mail, invitation code or exported cards in any file that would be published. This file and the rest of `docs/` are included.
  - The update: the app starts again by itself, but waits for an open form or a running search.
  - Sync: merging changes from two devices, deleting against editing, the order of cards.
  - The interface through [Testing Library](https://testing-library.com), as a user would see it: adding, editing, validation messages, delete and undo, search, follow-ups, imports, languages, full or broken storage.
- 25 [Playwright](https://playwright.dev) tests in a real browser. Two are for a phone; the others run against both the build and the dev server:
  - Drag and drop with a mouse, keyboard moves, and a reload to prove the move was saved.
  - Backup and calendar files through a real download, and the chart tooltip.
  - Dates in an American browser, and the first visit in a Slovak one.
  - The job search with a stand-in helper, so a test run doesn't spend anybody's plan.
  - Switching between dark and light.
  - Hard conditions: 1500 cards, full storage, four windows at once, extreme texts, and a clock that jumps.
  - A phone-sized run in all four languages.
- 10 tests of the desktop app: the first start, cards surviving a restart and a killed program, the job search inside, a page that can't reach files on the computer, closing over something half typed, shutting the computer down, a crashed page, a window remembered off the screen, and a second start.
- 42 checks of accounts against a real local Supabase: who can read and write what, invitations, two computers in step, working offline, and the last change sent even when the app is closed right after it. Start it with `npx supabase start`, then `npm run test:accounts`. They make their own accounts in the local database and never touch the real one.
- A real update of the packaged Linux app from a local stand-in for GitHub (`tests/update.local.mjs`, which says at the top how to run it): lost, stalled, cut and tampered downloads are refused, as is a folder that can't be written to. Then the app skips a version, waits for an open form, installs the newest, starts by itself and still has the cards.

The example data is dated relative to today, so the tests fix the clock. The last two suites run only by hand; CI runs the rest.

## Releases

| Workflow | When | What it does |
| --- | --- | --- |
| `ci.yml` | every pull request, and as the first part of `desktop.yml` on `main` | formatting, types, unit and end-to-end tests |
| `desktop.yml` | every pull request and push to `main` | builds the desktop app and tests it on Linux, Windows and Windows on ARM; on `main` it then makes a release |
| `pages.yml` | every push to `main`, or started by hand | publishes the web build to GitHub Pages, without waiting for the tests |

**Every push to `main` that passes the tests becomes a release**, and installed apps offer it within about ten minutes. So merge to `main` only what the people using the app should get.

- The version is `1.0.<run number of desktop.yml>`. Runs for pull requests count too, so numbers get skipped. Renaming the workflow file would start the numbers from 1 again, and installed apps wouldn't take a lower version for an update.
- The version in `package.json` is only for builds made on your own computer.
- Before publishing, `check-release.mjs` goes through the files the way an installed app will: the version, the names and the checksums. The release is a draft until every file is uploaded, so an app can't find half of one.
- Starting an old run again doesn't put an older version over a newer one.
- The text of the release is the message of the last commit.

**Secrets.** The repository needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` under **Settings → Secrets and variables → Actions**. Without them `desktop.yml` stops with an error on `main`, because the update would take accounts away. `pages.yml` doesn't check, and would publish a page without accounts.

## Keeping the documentation true

Some facts are written down in more than one place. When you change one, change the others:

| What changes | Where it's written |
| --- | --- |
| An AI, its model or sign-in command (`src/logic/ai.ts`) | README, section 5 of both user guides |
| The list of job sites (`server/jobs/portals.ts`) | the number in the README and here, the list in section 5 of both user guides |
| Names of buttons (`src/i18n`) | both user guides |
| The screens | `docs/screenshots`, in English and Slovak (`-sk`) |
| The number of tests | [Tests](#tests) |
