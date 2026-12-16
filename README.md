# applyboard

A board for keeping track of job applications: where each one stands, what you have to do next, and which of them are worth chasing. It's a desktop app for Windows and Linux that also runs in a browser, and it can look for jobs for you with Claude, Gemini or Codex.

![The board with example data](docs/screenshots/board.png)

**[Download for Windows or Linux](https://github.com/Fedik-True/applyboard/releases/latest)** · **[Try it in the browser](https://fedik-true.github.io/applyboard/)** (opens with example data; without an account nothing you type leaves the browser)

**User guide:** [English](docs/instruction.md) · [Slovensky](docs/instruction_sk.md)

## Why

When you're applying to a dozen places, the hard part isn't writing the applications. It's remembering things. Which ones haven't answered in a week? When is the interview with the second company? Was the salary range at that one 1 600 or 1 900? Is LinkedIn actually getting you interviews, or is it all coming from referrals? A spreadsheet holds that, but it never tells you when it's time to do something.

## Getting started

1. **Install the app** from the [latest release](https://github.com/Fedik-True/applyboard/releases/latest): `applyboard-windows-setup.exe` for Windows (x64 and ARM64), `applyboard-linux-x86_64.AppImage` for Linux. The [guide](docs/instruction.md#17-the-desktop-app) covers the installation and the warning Windows shows.
2. **Create your account** with an invitation code, or continue without one. See [Accounts](#accounts).
3. **Sign in to an AI** of your choice, if you want the app to look for jobs. See [Finding jobs](#finding-jobs).

Later versions install with one click on the **Update** button.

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
- The menu exports a JSON backup, imports it back, and exports a CSV for a spreadsheet.

The whole app, the example data included, is in English, Slovak, Czech and German. Dates are DD.MM.YYYY and times 24-hour everywhere. Dark mode follows the system or a switch in the header.

## Accounts

Everybody who uses the app has their own account and their own board. Accounts share nothing: the database gives each one its own cards and no others. What an account gives you is the same board on every computer where you sign in. Changes made offline are merged later.

- Signing up takes an e-mail address, a password and an invitation code from whoever runs the app. The server is a free one, meant for a few people.
- An account is optional. Without one, your cards are saved on the device and nowhere else.
- Accounts live in a [Supabase](https://supabase.com) database. [docs/accounts.md](docs/accounts.md) says how to invite somebody, what the database holds, and how to set up your own.

## Finding jobs

Say what, where and how far from there, and an AI goes through 34 Slovak and Czech job sites. What fits lands in *Want to apply*, filled in and with a link to the real ad. **Refresh offers** repeats the search later and adds only what's new.

![The search form](docs/screenshots/search.png)

You choose the AI in the search form. Each one is a program on your own computer that you sign in to once, from a terminal, with your own account at its provider:

| AI | Program | What you sign in with | Command |
| --- | --- | --- | --- |
| **Claude** | [Claude Code](https://code.claude.com/docs) | a paid Claude plan | `claude auth login` |
| **Gemini** | [Antigravity CLI](https://antigravity.google) | a Google account, a free one is enough | `agy login` |
| **Codex** | [Codex CLI](https://developers.openai.com/codex) | a ChatGPT account, a free one is enough | `codex login` |

The app shows the command that installs a missing program and opens the terminal with the sign-in. It never sees the sign-in itself, and it doesn't use API keys, so a search counts towards the limits of your plan and is never billed separately.

The search works in the desktop app, or when you run the project yourself. It isn't part of the public page: a web page can neither read other sites nor start a program. The [guide](docs/instruction.md#5-finding-jobs) lists the sites, and the ones left out because they don't let programs in.

## Running it from source

With Node.js 24 or newer:

```bash
npm install
npm run dev        # http://localhost:5173, job search included
npm run desktop    # the desktop app
npm test           # unit and component tests
```

Without a `.env` file the app is built without accounts; everything else works. [docs/development.md](docs/development.md) has the rest: the other commands, how the code is laid out and why, the tests, and how a push to `main` becomes a release.

## Documentation

| | |
| --- | --- |
| [User guide](docs/instruction.md) ([slovensky](docs/instruction_sk.md)) | Everything you can do in the app, from the installation to solving problems |
| [Accounts and the server](docs/accounts.md) | For whoever runs the app: invitations, forgotten passwords, your own Supabase project |
| [Development](docs/development.md) | Commands, code, design decisions, tests and releases |

## Limits

- Without an account the data lives on one device, and clearing the site's data deletes the board, which is what the backup is for.
- The Windows installer isn't signed, so Windows warns about an unknown publisher. Updates are checked against a checksum from the same GitHub release, so whoever can push to the repository can change the installed apps.
- Whoever runs the server can read what's in the accounts; the cards aren't encrypted end to end.
- Reminders appear when the app is open. There are no notifications; the calendar export is the way around that, and it's a copy that doesn't update itself.
- The job search depends on how 34 websites look today. When one changes its pages, the search goes on without it, and the line under the buttons says which sites answered and how many ads each had.
- The AI can misjudge an ad or a distance, so read the ad before applying.
- The stats are plain counts. With ten or twenty applications, one more interview changes a rate by a lot, and the page says so.

## Design

The look borrows from two places. One is the Swiss poster grid of Josef Müller-Brockmann and his peers: one typeface ([Archivo](https://fonts.google.com/specimen/Archivo), used here in several widths), thick and hairline rules instead of boxes, and large numbers. The other is the library index card, a thick top edge and a red rule under the heading. Red is used only for what needs attention today, and every reminder also has its own shape (filled, half-filled, outlined, dotted), so colour is never the only signal.

<p>
  <img src="docs/screenshots/drag-dark.png" alt="Dragging a card in dark mode" width="62%">
  <img src="docs/screenshots/phone.png" alt="The board on a phone" width="24%">
</p>

## How it was built

Built with an AI coding agent (Claude Code), including the tests that check it.

## License

[MIT](LICENSE)
