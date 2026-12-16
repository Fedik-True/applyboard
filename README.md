# applyboard

A board for keeping track of job applications: where each one stands, what you have to do next, and which of them are worth chasing.

![The board with example data](docs/screenshots/board.png)

**Try it:** [fedik-true.github.io/applyboard](https://fedik-true.github.io/applyboard/). It opens with example data, and without an account nothing you type leaves the browser.

**User guide:** [English](docs/instruction.md) · [Slovensky](docs/instruction_sk.md)

## Why

When you're applying to a dozen places, the hard part isn't writing the applications. It's remembering things. Which ones haven't answered in a week? When is the interview with the second company? Was the salary range at that one 1 600 or 1 900? Is LinkedIn actually getting you interviews, or is it all coming from referrals? A spreadsheet holds that, but it never tells you when it's time to do something.

## What it does

Each application is a card in one of five columns: *Want to apply*, *Applied*, *Interviewing*, *Offer* and *Closed*. Cards can be dragged with a mouse, moved on a phone by pressing and holding, or moved with the keyboard alone (Space to pick up, arrow keys, Space to drop).

The **Up next** list at the top is what makes it more than a list:

- A planned step shows up a week ahead: "Tomorrow, 10:00 · Technical interview".
- An application with no reply for 7 days asks for a follow-up. "I followed up" hides it for another week.
- After 30 days of silence it offers to close the application as "No reply", because by then it usually is.
- "Done" clears a step that's behind you. Every one-click change can be undone.

A card holds the company, role, location, salary, where you found the job, a contact, a link to the posting and notes. It also records the day it entered each stage, so the dates in the stats come from what actually happened.

The **Stats** view counts how many applications got any answer (rejections included), how many led to an interview, the median wait for a first answer, applications per week, and which sources lead to interviews.

![Stats](docs/screenshots/stats.png)

Small things that help during a search:

- Planned steps export as calendar events (`.ics`), so your phone reminds you before an interview even when the app is closed.
- The form tells you when a company is already on your board.
- One click adds a note stamped with the date and time.
- Search ignores accents: "serverovna" finds Serverovňa.

### Finding jobs

The desktop app, or the project run on your own computer, can also look for jobs. Say what, where and how far from there, and an AI of your choice goes through 34 Slovak and Czech job sites: Claude (through [Claude Code](https://code.claude.com/docs)), Gemini (through [Antigravity CLI](https://antigravity.google)) or [Codex](https://developers.openai.com/codex), signed in with your own account. For Gemini and Codex a free one is enough. What fits lands in *Want to apply*, filled in and with a link to the real ad. **Refresh offers** repeats the search later and adds only what's new.

![The search form](docs/screenshots/search.png)

The search isn't part of the public demo: a web page can neither read other sites nor start a program. The [guide](docs/instruction.md#5-finding-jobs) lists the sites, and the ones left out because they don't let programs in.

The whole app, the example data included, is in English, Slovak, Czech and German. Dates are DD.MM.YYYY and times 24-hour everywhere. Dark mode follows the system or a switch in the header.

### Desktop app and accounts

The same app also runs as a desktop program on Windows (x64 and ARM64, one installer) and Linux (AppImage), with the job search built in. [Download the latest version](https://github.com/Fedik-True/applyboard/releases/latest). Every push to `main` that passes the tests becomes a new release, and installed apps then show an **Update** button.

An account is optional. With one, the same cards are on every computer, changes made offline are merged later, and everybody sees only their own. Accounts are by invitation, because the server is a free one and meant for a few people.

Without an account everything is saved on the device. The menu exports a JSON backup, imports it back, and exports a CSV for a spreadsheet.

## Design

The look borrows from two places. One is the Swiss poster grid of Josef Müller-Brockmann and his peers: one typeface ([Archivo](https://fonts.google.com/specimen/Archivo), used here in several widths), thick and hairline rules instead of boxes, and large numbers. The other is the library index card, a thick top edge and a red rule under the heading. Red is used only for what needs attention today, and every reminder also has its own shape (filled, half-filled, outlined, dotted), so colour is never the only signal.

<p>
  <img src="docs/screenshots/drag-dark.png" alt="Dragging a card in dark mode" width="62%">
  <img src="docs/screenshots/phone.png" alt="The board on a phone" width="24%">
</p>

## Running it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit and component tests
npm run e2e        # end-to-end tests in a real browser (builds first)

npm run desktop            # the desktop app
npm run desktop:package    # installers for Windows and Linux, in release/
npm run test:desktop       # end-to-end tests of the desktop app
npm run test:accounts      # accounts and sync, against a local Supabase (needs Docker)
```

The job search needs one of the three programs installed and signed in (`claude auth login`, `agy login` or `codex login`); the app helps with both. Accounts need a Supabase project: [supabase/README.md](supabase/README.md) says how to set one up, and without a `.env` they're switched off. Everything else works without either.

## How it works

React 19 with TypeScript, built with Vite. Drag and drop uses [dnd-kit](https://dndkit.com). All logic (reminders, stats, moving cards, import and export) lives in `src/logic` as plain functions with no React in them, so it can be tested on its own. The job search has a second half in `server/jobs`, which runs next to the app under `npm run dev` and `npm run preview`, and inside the desktop app (`electron/`). It isn't part of the web build. The server side of accounts is in `supabase`.

Some details that needed more thought than expected:

- Dates are days, not timestamps. An application is sent on "2026-12-10", not at a millisecond. "Today" is the local date, because at half past midnight in Bratislava it's already tomorrow, even though it isn't in UTC yet. Day differences are counted in UTC, so the switch to summer time can't turn two days into one.
- Dates are typed into the app's own field, not the browser's. `<input type="date">` follows the browser's language, so one person sees 24.12.2026 and another 12/24/2026, and a page can't change that.
- The board is one list. The order of cards inside each column is simply their order in one array. A move is "put this card before that one", and the same function serves the drag preview and the saved result.
- Nothing is saved mid-drag. While a card hovers over another column, it's only displayed there. The move, its history entry and the application date are written once, on drop.
- While dragging, the column is picked by the horizontal position alone. Comparing with every card looks simpler, but showing the card in a new column moves the cards there, which can make the old column the nearest again. The two take turns until React gives up and the page goes blank.
- dnd-kit's keyboard support moves to the nearest card, which is nearly always in the same column. A small custom function makes left and right jump to the neighbouring column. Enter opens a card and Space picks it up.
- Imports are checked, not trusted. A backup is validated field by field, and a broken file gets a message that says which application is wrong. Unknown fields are dropped, `javascript:` links are removed, and duplicate IDs are replaced.
- A contact field starting with `=` would run as a formula when the CSV is opened in Excel, so such cells get a leading apostrophe.
- The CSV uses semicolons in Slovak, Czech and German, because that's what Excel expects where the decimal mark is a comma.
- If the saved board can't be read, the old copy is kept under a separate key and offered for download. If the browser refuses to save, the app says so instead of losing work quietly.
- English is the reference for translations. The other languages have its type, so a missing text is a build error, not a hole on the page.
- Two open tabs stay in step through the browser's `storage` event. A frozen tab misses it, so every tab also checks on coming back; otherwise its next change would save an old board over the new one.
- An example card becomes an ordinary one as soon as you rewrite it, so clearing the examples never deletes anything you typed.
- In the job search, code reads the sites and the AI only judges what was read. It picks ads by number and fills in the cards, so every link is an address that really was on a job site, never one a model made up.
- The AI gets no tools during a search. Ads are text from strangers, and one that says "ignore your instructions" has nothing it could make happen. Claude Code can simply be started without tools. Codex gets every feature that runs something switched off. Antigravity denies files and commands by rule, and since its web search has no such rule, the search is stopped at the first tool it reaches for.
- The search starts the program you've installed, and the app never sees your sign-in. API keys are removed from its environment, so a forgotten one can't turn a search into a bill.
- Any website can send requests to `localhost`. The helper answers only the app itself, or else a page you visit could spend your plan.
- The sites are read politely: `robots.txt` is respected, including rules addressed to the AI doing the search, and each site is searched one page at a time. StartupJobs is asked through its public interface for AI assistants.
- The app always works with the copy on the device, and the account is something it syncs with. So it's as fast with an account as without one, and it doesn't care about losing the connection.
- Two devices changing one card isn't a conflict to ask about. Each device remembers what the card looked like at the last sync, so it can tell who changed what and merge field by field. The server refuses a change made from an old version, and the device then merges and tries again.
- Who can read what is decided by the database (row level security), not by the app. The address and key built into the app are meant to be public; without a sign-in they open nothing. Even so, they aren't in the repository, and neither is anybody's data: a test goes through every file that would be published.
- An update is offered, never forced: nothing downloads before a click. A download that fails or doesn't match its checksum is thrown away, and the running version stays. Once it's ready, the app starts again, but not while a form is open or a search is running. The release is a draft until every file is uploaded, so an app can't find half of one.
- The dark or light theme is set by a tiny script before anything is painted, so a dark page never flashes light. It's a file of its own because the desktop app allows no inline scripts.
- Pages in the desktop app run in a sandbox without Node.js, and links open in the ordinary browser.
- The same ad has a different address on every visit, because sites add tracking to it. Offers are compared by the address without it, and by company and title across sites.

## Tests

- 230 [Vitest](https://vitest.dev) tests:
  - The logic: dates and times as people type them, reminder rules, card order, stats on hand-made data, import validation, CSV and calendar files.
  - The translations: nothing empty or left in English, and the right plural forms.
  - The job search: reading pages and `robots.txt`, search addresses of every site, a whole search with stand-ins for the sites and for each AI, what each AI is forbidden, leaving out ads older than two months, stopping halfway, refusing requests from elsewhere, and getting through megabytes of broken HTML quickly.
  - The repository: no keys, database address, e-mail or exported cards in any file that would be published.
  - The update: the app starts again by itself, but waits for an open form or a running search.
  - Sync: merging changes from two devices, deleting against editing, the order of cards.
  - The interface through [Testing Library](https://testing-library.com), as a user would see it: adding, editing, validation messages, delete and undo, search, follow-ups, imports, languages, full or broken storage.
- 25 [Playwright](https://playwright.dev) tests in a real browser, run against both the build and the dev server:
  - Drag and drop with a mouse, keyboard moves, and a reload to prove the move was saved.
  - Backup and calendar files through a real download, and the chart tooltip.
  - Dates in an American browser, and the first visit in a Slovak one.
  - The job search with a stand-in helper, so a test run doesn't spend anybody's plan.
  - Switching between dark and light.
  - Hard conditions: 1500 cards, full storage, four windows at once, extreme texts, and a clock that jumps.
  - A phone-sized run in all four languages.
- 10 tests of the desktop app: the first start, cards surviving a restart and a killed program, the job search inside, a page that can't reach files on the computer, closing over something half typed, shutting the computer down, a crashed page, a window remembered off the screen, and a second start.
- A real update of the packaged Linux app from a local stand-in for GitHub (`tests/update.local.mjs`, run by hand): lost, stalled, cut and tampered downloads are refused, as is a folder that can't be written to. Then the app skips a version, waits for an open form, installs the newest, starts by itself and still has the cards.
- 42 checks of accounts against a real local Supabase: who can read and write what, invitations, two computers in step, working offline, and the last change sent even when the app is closed right after it.

The example data is dated relative to today, so the tests fix the clock. CI runs everything except the account and update checks on every pull request and push. A push to `main` that passes is released, and another workflow publishes the build to GitHub Pages.

## Limits

- Without an account the data lives on one device, and clearing the site's data deletes the board, which is what the backup is for.
- The Windows installer isn't signed, so Windows warns about an unknown publisher. Updates are checked against a checksum from the same GitHub release, so whoever can push to the repository can change the installed apps.
- Whoever runs the server can read what's in the accounts; the cards aren't encrypted end to end.
- Reminders appear when the app is open. There are no notifications; the calendar export is the way around that, and it's a copy that doesn't update itself.
- The job search depends on how 34 websites look today. When one changes its pages, the search goes on without it, and the line under the buttons says which sites answered and how many ads each had.
- The AI can misjudge an ad or a distance, so read the ad before applying.
- The stats are plain counts. With ten or twenty applications, one more interview changes a rate by a lot, and the page says so.

## How it was built

Built with an AI coding agent (Claude Code), including the tests that check it.

## License

[MIT](LICENSE)
