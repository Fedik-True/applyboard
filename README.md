# applyboard

A board for keeping track of job applications: where each one stands, what you have to do next, and which of them are worth chasing.

![The board with example data](docs/screenshots/board.png)

**Try it:** [fedik-true.github.io/applyboard](https://fedik-true.github.io/applyboard/). It opens with example data, and nothing you type leaves the browser.

## Why

When you're applying to a dozen places, the hard part isn't writing the applications. It's remembering things. Which ones haven't answered in a week? When is the interview with the second company? Was the salary range at that one 1 600 or 1 900? Is LinkedIn actually getting you interviews, or is it all coming from referrals? A spreadsheet holds that, but it never tells you when it's time to do something.

## What it does

Each application is a card in one of five columns: *Want to apply*, *Applied*, *Interviewing*, *Offer* and *Closed*. Cards can be dragged with a mouse, moved on a phone by pressing and holding, or moved with the keyboard alone (Space to pick up, arrow keys, Space to drop).

The **Up next** list at the top is what makes it more than a list:

- A planned step shows up a week ahead: "Tomorrow, 10:00 · Technical interview".
- An application with no reply for 7 days asks for a follow-up. "I followed up" hides it for another week.
- After 30 days of silence it offers to close the application as "No reply", because by then it usually is.

A card holds the company, role, location, salary, where you found the job, a contact, a link to the posting and notes. It also records the day it entered each stage, so the dates in the stats come from what actually happened.

The **Stats** view counts how many applications got any answer (rejections included), how many led to an interview, the median wait for a first answer, applications per week, and which sources lead to interviews.

![Stats](docs/screenshots/stats.png)

Everything is saved in the browser's local storage. The menu exports a JSON backup, imports it back, and exports a CSV that opens correctly in Excel.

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
```

## How it works

React 19 with TypeScript, built with Vite. Drag and drop uses [dnd-kit](https://dndkit.com). All logic (reminders, stats, moving cards, import and export) lives in `src/logic` as plain functions with no React in them, so it can be tested on its own.

Some details that needed more thought than expected:

- Dates are days, not timestamps. An application is sent on "2026-12-10", not at a millisecond. "Today" is the local date, because at half past midnight in Bratislava it's already tomorrow, even though it isn't in UTC yet. Day differences are counted in UTC, so the switch to summer time can't turn two days into one.
- The board is one list. The order of cards inside each column is simply their order in one array. A move is "put this card before that one", and the same function serves the drag preview and the saved result.
- Nothing is saved mid-drag. While a card hovers over another column, it's only displayed there. The move, its history entry and the application date are written once, on drop.
- dnd-kit's keyboard support moves to the nearest card, which is nearly always in the same column. A small custom function makes left and right jump to the neighbouring column. Enter opens a card and Space picks it up.
- Imports are checked, not trusted. A backup is validated field by field, and a broken file gets a message that says which application is wrong. Unknown fields are dropped, `javascript:` links are removed, and duplicate IDs are replaced.
- A contact field starting with `=` would run as a formula when the CSV is opened in Excel, so such cells get a leading apostrophe.
- If the saved board can't be read, the old copy is kept under a separate key before the app starts empty.
- Two open tabs stay in step through the browser's `storage` event.

## Tests

- 46 [Vitest](https://vitest.dev) tests:
  - The logic: date edge cases, reminder rules, card order, stats on hand-made data, import validation, CSV escaping.
  - The interface through [Testing Library](https://testing-library.com), as a user would see it: adding, editing, validation messages, delete and undo, search, follow-ups, imports.
- 7 [Playwright](https://playwright.dev) tests in a real browser:
  - Drag and drop with a mouse, keyboard moves, and a reload to prove the move was saved.
  - Backup round trip through a real download, and the chart tooltip.
  - A phone-sized run.

The example data is dated relative to today, so the tests fix the clock. CI runs everything on every push, and a second workflow publishes the build to GitHub Pages.

## Limits

- The data lives in one browser. There's no account and no sync, and clearing the site's data deletes the board, which is what the backup is for.
- Reminders appear when the app is open. There are no notifications.
- The stats are plain counts. With ten or twenty applications, one more interview changes a rate by a lot, and the page says so.

## How it was built

Built with an AI coding agent (Claude Code), including the tests that check it.

## License

[MIT](LICENSE)
