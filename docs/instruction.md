# applyboard: user guide

*Slovenská verzia: [instruction_sk.md](instruction_sk.md)*

Everything you can do in applyboard, in the order you're likely to need it.

**Contents**

1. [First start](#1-first-start)
2. [The screen at a glance](#2-the-screen-at-a-glance)
3. [Language](#3-language)
4. [Adding an application](#4-adding-an-application)
5. [Finding jobs](#5-finding-jobs)
6. [Dates and times](#6-dates-and-times)
7. [Opening, editing and deleting a card](#7-opening-editing-and-deleting-a-card)
8. [Moving cards between columns](#8-moving-cards-between-columns)
9. [Up next: reminders](#9-up-next-reminders)
10. [Reminders in your own calendar](#10-reminders-in-your-own-calendar)
11. [Notes](#11-notes)
12. [Search](#12-search)
13. [Stats](#13-stats)
14. [Backup, export and import](#14-backup-export-and-import)
15. [Keyboard shortcuts](#15-keyboard-shortcuts)
16. [On a phone](#16-on-a-phone)
17. [The desktop app](#17-the-desktop-app)
18. [An account: the same cards everywhere](#18-an-account-the-same-cards-everywhere)
19. [Where your data is](#19-where-your-data-is)
20. [When something goes wrong](#20-when-something-goes-wrong)

## 1. First start

1. **Install the app** as described in [section 17](#17-the-desktop-app). You can also use it on the [public page](https://fedik-true.github.io/applyboard/) without installing anything, only without the job search.
2. **Create an account, or skip it.** The desktop app offers one on its first start. With an account, your cards are on every computer where you sign in, and other users never see them. You need an invitation code from whoever runs the app ([section 18](#18-an-account-the-same-cards-everywhere)). **Continue without an account** skips it, and you can come back to it at any time.
3. **Sign in to an AI**, if you want the app to look for jobs for you. You choose Claude, Gemini or Codex and sign in from a terminal with your own account there ([section 5](#5-finding-jobs)).

These are two separate sign-ins. The applyboard account keeps your cards; the AI account does the searching. Each works without the other.

**The examples.** A new account starts with an empty board. Without an account, the app opens with 17 made-up applications, so you can try everything without typing. A strip at the top gives you two choices:

- **Start my own board** removes the examples. Cards you've added yourself in the meantime stay, and so do examples you've rewritten: once you change what's written on one, it's yours.
- **Keep the examples** only hides the strip.

Without an account, the examples can be brought back at any time from the menu: **⋯ → Show the example data**. While the strip is showing, their dates move along with the calendar, so they always look current.

## 2. The screen at a glance

![The board](screenshots/board.png)

| Part | What it's for |
| --- | --- |
| **Board / Stats** | Switches between the cards and the numbers |
| **Flag** | Language |
| **Moon / sun** | Switches to dark or light mode |
| **Search** | Filters the cards (only on the board) |
| **⋯** | Backup, exports, import, examples, delete everything |
| **Update** | Appears only in the desktop app, when there's a new version |
| **Person** | Your account. A dot means you're signed in; a red one, that some changes haven't reached the account yet. |
| **+ Add** | A new application |
| **Find jobs / Refresh offers** | Searches job sites for you (only when the app runs on your computer) |
| **Up next** | What needs you, most urgent first |
| **Five columns** | Where each application stands |

The five columns:

| Column | What belongs there |
| --- | --- |
| **Want to apply** | Jobs you've found but haven't applied to |
| **Applied** | The application is sent and you're waiting |
| **Interviewing** | Calls, interviews, test tasks |
| **Offer** | They want you |
| **Closed** | Rejections, no replies, withdrawn applications, and the job you took |

The big number is how many cards the column holds. The **+** next to it adds a card straight into that column.

**Light and dark mode.** At first the app follows your system. The moon or sun next to the flag switches the mode, and from then on your choice applies, on each device separately.

## 3. Language

Click the flag at the top right, left of the search, and pick **SK**, **CZ**, **DE** or **EN** from the list. The flag shows the one in use. Everything changes at once, the example cards included, and the app remembers your choice. What you've written yourself is never translated.

On the first visit the app picks the language of your browser. If it isn't one of the four, it starts in English.

## 4. Adding an application

Click **+ Add**, press **N**, or use the **+** at the top of a column.

![The form](screenshots/editor.png)

Only **Company** and **Role** are required.

| Field | Notes |
| --- | --- |
| **Company** | If it's already on your board, the form tells you which role and stage. You can still add it. |
| **Role** | The job title |
| **Stage** | The column the card goes to |
| **Applied on** | The day you sent it. Empty means today. Not shown for *Want to apply*. |
| **Why it ended** | Only for *Closed*: rejected, no reply, I withdrew, I declined the offer, accepted |
| **Next step** | What, when and optionally at what time. This is what the reminders are made of. |
| **Location, Salary, Contact** | Free text |
| **Found it on** | Where you found the job. The stats compare these, so it's worth filling in. |
| **Job posting** | The whole address, starting with `https://`. **Open** next to it opens the posting in a new tab. |
| **Notes** | Anything. See [Notes](#11-notes). |

**Next step** and **Found it on** offer suggestions as you type, but you can write anything.

For a *Closed* application, **Applied on** can stay empty if you never applied, for example because the posting disappeared. It then doesn't count as a sent application in the stats.

## 5. Finding jobs

The app can search Slovak and Czech job sites for you and put what it finds into *Want to apply*.

**What it needs.** The [desktop app](#17-the-desktop-app) (or the project started with `npm run dev`), and one of three AIs on the same computer, signed in with your own account:

| AI | Program | What you sign in with | Sign-in command | Model |
| --- | --- | --- | --- | --- |
| **Claude** | [Claude Code](https://code.claude.com/docs) | a paid Claude plan | `claude auth login` | Claude Sonnet 5.5 |
| **Gemini** | [Antigravity CLI](https://antigravity.google) | a Google account, a free one is enough | `agy login` | Gemini 4 Hydrogen |
| **Codex** | [Codex CLI](https://developers.openai.com/codex) | a ChatGPT account, a free one is enough | `codex login` | GPT-6 Luna |

Free accounts have lower limits, and Google and OpenAI can change them at any time. When a limit runs out, the app says so and you can choose another AI.

**Choosing an AI and signing in.** You choose the AI at the bottom of the **Find jobs** form; until you do, it's Claude. The line under the choice says whether it's signed in on this computer. If it isn't, the form shows what to do:

1. **Install the program**, if it's missing. Copy the command from the form and paste it into a terminal, on Windows into PowerShell.
2. **Open the terminal** with the button of that name. It opens with the sign-in command from the table. When you switch to an AI that's installed but not signed in, the terminal opens by itself.
3. **Confirm the sign-in in the browser** that opens from the terminal, with your own account. The form notices within a few seconds.

If the AI isn't signed in when you create or sign in to an applyboard account, the same steps appear right after it in a window of their own, for example **Connect Claude**. **Later** closes it, and you can come back to it from the line under the **Find jobs** button.

You sign in once on every computer, and every computer remembers its own choice of AI. The app never sees your password or sign-in. On the public page the buttons aren't shown, because a web page can neither read other sites nor start a program.

**The first search.** Click **Find jobs** above the board.

![The search form](screenshots/search.png)

| Field | Notes |
| --- | --- |
| **What job** | In your own words, in any language. The AI works out what to look for in Slovak, Czech and English. |
| **Where** | A town, or a whole country. Can stay empty if you tick remote work. |
| **Distance from there** | In a straight line. Nearby places across the border count too. |
| **Fully remote jobs too** | Adds jobs done entirely from home, wherever the company is |
| **Anything else that matters** | Experience, pay, working hours, what you don't want |
| **New offers at most** | 5 to 25 for one search |
| **Which AI does the search** | Claude, Gemini or Codex |

A search takes about a minute or two. You can use the app in the meantime, but don't close or reload the page: that stops the search, the same as **Cancel**.

The offers appear at the top of *Want to apply*, the best fitting first, with the company, role, location, salary, contact, the site they were found on, a link to the real ad and a short summary in the notes. What the ad doesn't say stays empty. If you don't want them, click **Undo** within 8 seconds and all of them disappear.

Ads published more than two months ago are left out. The last line of the notes says when the ad was published. A few sites don't say, and then the note says that instead: check such an ad before you spend time on it.

**Refresh offers** repeats the last search with one click and adds only what's new. It leaves out:

- every ad that's on your board, in any column,
- the same job advertised on another site, if the company and the job title match,
- ads it has already offered you, even if you've deleted the card since,
- ads the AI has already judged as unsuitable.

If more ads fit than the limit allows, the next refresh brings the rest. To start from scratch, use **Find jobs** again: it remembers what you filled in last time, and then leaves out only what's on the board.

Click the line with the last search to see which sites were read and which didn't answer.

**Which sites.** 34 of them:

- **Slovakia:** Profesia.sk, Kariéra.sk, Worki.sk, Pretlak, Práca za rohom, No Fluff Jobs, Brigada.sk, Fajn brigády, Bazoš.sk, Lugera, Trenkwalder, Talent Solutions
- **Czechia:** Jobs.cz, Prace.cz, StartupJobs, Profesia.cz, JenPráce, Práce za rohem, Easy-práce, DobráPráce, Práce-brigády, Talent.com, Jobstack.it, Cocuma, Expats.cz, KdeJePráce, Pracomat, Flek.cz, Kariera.cz, No Fluff Jobs, Randstad, ManpowerGroup, GastroJobs, Bazoš.cz

LinkedIn, Indeed, Glassdoor, Volnamista.cz, Careerjet, Jooble and a few smaller ones are missing because they don't let programs read them. The Slovak state portal (sluzbyzamestnanosti.gov.sk) shows its list only after signing in. It's worth looking at those yourself.

**What it costs.** Nothing extra, but every search counts towards the limits of the account the AI is signed in with. It always uses the model from the table with medium effort. The app doesn't use API keys, which are billed per use. A refresh uses less, because it only looks at new ads.

**Good to know.** The AI picks and summarises, so read the ad itself before you apply. Distances are its estimate, and a small job site can be down or change its pages. What you filled in is remembered on this device, and in your account if you have one.

## 6. Dates and times

Dates are always **DD.MM.YYYY** and times **HH:MM** on a 24-hour clock, in every language and whatever your browser is set to.

![Picking a date](screenshots/calendar.png)

Type a date or pick it from the calendar behind the small icon. When typing you can be lazy; the app tidies it up when you leave the field:

| You type | You get |
| --- | --- |
| `1.2.2027`, `1. 2. 2027`, `1/2/2027`, `01022027`, `1.2.27` | `01.02.2027` |
| `9`, `9:00`, `9.00`, `900` | `09:00` |
| `1430` | `14:30` |

The day always comes first. Dates that don't exist (31.02.) and times like `2:30 PM` get a message instead of being saved. **Applied on** can't be in the future.

In the calendar, the arrow keys move by a day or a week, **Page Up** and **Page Down** by a month, **Enter** picks the day, and **Escape** closes only the calendar.

## 7. Opening, editing and deleting a card

**Open** a card by clicking it, or by selecting it with Tab and pressing Enter. Clicking a row in *Up next* opens the same card.

**Save** stores the changes. **Cancel** or **×** closes the form without saving.

If you've changed something and press **Escape** or click outside the form, the app asks **Discard your changes?** first. Pressing Escape a second time discards them. The browser also asks before it closes or reloads the page with an unsaved form.

**History** at the bottom of the form shows the day the card entered each stage. If you correct *Applied on*, the history follows.

**Delete** is at the bottom left and asks once more. Afterwards you have 8 seconds to click **Undo** in the message at the bottom of the screen.

## 8. Moving cards between columns

- **Mouse:** drag the card. Drop it between others to choose its place, or in the empty space below them to put it last.
- **Touch:** press and hold for a moment, then drag.
- **Keyboard:** select the card with Tab, press **Space** to pick it up, use the arrow keys, press **Space** again to drop it. **Escape** cancels.
- **Form:** change **Stage** and save.

What happens on its own:

- Moving a card out of *Want to apply* sets **Applied on** to today. You can correct it in the form.
- Moving a card to *Closed* clears its next step. Open the card to say why it ended.
- Dropping a card in the wrong column and moving it back the same day leaves no trace in the history.

While you're searching, cards can be opened but not dragged.

## 9. Up next: reminders

The list at the top puts together everything that needs you. Each kind has its own mark, so you can tell them apart without colour:

| Mark | Meaning | When it shows up |
| --- | --- | --- |
| Filled red square | Overdue | The planned day has passed |
| Half-filled red square | Today | The step is planned for today |
| Filled black square | Coming up | The step is within 7 days |
| Outlined square | Time to follow up | 7 days without a reply after applying, or 10 days without news after an interview |
| Dotted square | Probably nothing | 30 days without a reply |

The buttons in the rows:

- **Done** clears a step that's today or overdue.
- **I followed up** hides the reminder and starts the waiting time over.
- **Close as no reply** moves the application to *Closed* with the reason *No reply*.

After each of them you can click **Undo** for 8 seconds.

The list shows four items; **Show all** opens the rest. An application with a planned step gets no follow-up reminder, because you already know what's next.

## 10. Reminders in your own calendar

The app can't notify you while it's closed, but your calendar can:

- **One step:** open the card and click **Add to calendar** under *Next step*.
- **All of them:** **⋯ → Export planned steps**. This covers today and later.

Both download an `.ics` file. Open it, or import it into Google Calendar, Apple Calendar or Outlook. A step with a time becomes a one-hour event with a reminder an hour before. A step without a time becomes an all-day event with a reminder at 09:00.

The calendar gets a copy. If you change the date in applyboard later, export the step again.

## 11. Notes

Notes hold up to 20,000 characters. **New dated note** below them adds a line with the current date and time and puts the cursor behind it:

```
10.12.2026 14:05 – Petra from HR called, second round next week
```

That way one card keeps a diary of the whole process.

## 12. Search

Type into the search at the top, or press **/** from anywhere. It looks through company, role, location, salary, source, contact, notes and the next step.

- Several words all have to match: `bratislava linkedin`.
- Accents and capitals don't matter: `serverovna` finds *Serverovňa*.

The columns then show, for example, *2 of 6*. **Escape** or **Clear** ends the search.

## 13. Stats

![Stats](screenshots/stats.png)

- **Applications sent:** and how many are still waiting.
- **Heard back:** the share that got any answer, rejections included. Silence and applications you withdrew don't count as answers.
- **Got an interview:** the share that led to an interview.
- **Typical wait for an answer:** the median number of days from applying to the first answer.
- **Applications per week:** the last 10 weeks. Hover over a column for the number, or open **Show as a table**.
- **How far they got:** how many applications ever reached each stage.
- **How they ended:** reasons of the closed ones.
- **Where the interviews came from:** compares the places where you find jobs.

Jobs in *Want to apply* aren't counted. With a handful of applications the percentages jump around a lot, so don't read too much into them.

## 14. Backup, export and import

![The menu](screenshots/menu.png)

Everything is in the **⋯** menu.

| Item | What it does |
| --- | --- |
| **Export a backup** (JSON) | The whole board in one file. Only this one can be imported back. |
| **Export for a spreadsheet** (CSV) | A table for Excel, LibreOffice or Google Sheets, with headings in the current language |
| **Export planned steps** (ICS) | Events for your calendar |
| **Import a backup…** | Loads a JSON backup. It **replaces** the current board and asks first. **Undo** brings the old board back for 8 seconds. |
| **Show the example data** | Replaces the board with the examples and asks first. **Undo** works here too. |
| **Delete everything…** | Empties the board and asks first. There's no undo. |

**Moving to another computer or browser:** sign in to the same [account](#18-an-account-the-same-cards-everywhere) there. Without an account, export a backup, move the file, and import it there.

With an account, an import and **Delete everything…** change the board on all your devices, and **Show the example data** isn't in the menu.

**Make a backup now and then**, and always before clearing browser data.

## 15. Keyboard shortcuts

| Key | What it does |
| --- | --- |
| **N** | New application |
| **/** | Search |
| **Tab**, **Enter** | Select and open a card |
| **Space**, arrows, **Space** | Pick up, move and drop a card |
| **Escape** | Cancel a move, clear the search, close the menu, calendar or form |
| **↑ ↓** | Move through the **⋯** menu and the list of languages |

**N** and **/** don't work while you're typing in a field.

## 16. On a phone

Swipe sideways to go through the columns. Press and hold a card to drag it, or open it and change its **Stage**, which is usually faster.

## 17. The desktop app

The same app in a window of its own, with the job search built in. No terminal and no browser needed.

**Windows** (ordinary computers and ones with an ARM processor): download `applyboard-windows-setup.exe` from the [latest version](https://github.com/Fedik-True/applyboard/releases/latest) and run it. It's one file for both and installs the right version by itself. The installer isn't signed with a paid certificate, so Windows may warn about an unknown publisher: click **More info → Run anyway**, but only if you got the file from someone you trust. Then start applyboard from the desktop or the Start menu. To remove it: **Settings → Apps**.

**Linux** (64-bit Intel and AMD): the file `applyboard-linux-x86_64.AppImage` from the [latest version](https://github.com/Fedik-True/applyboard/releases/latest) is the whole app and isn't installed. Allow it to run once, then start it with a double click:

```bash
chmod +x applyboard-linux-x86_64.AppImage
```

**Updates.** When a new version comes out, a red **Update** button appears at the top within ten minutes. Click it and the version downloads, the app closes, and the new one opens by itself. You can go on working during the download. If a form is open or a job search is running when it finishes, the app waits until you close the form or the search ends. Your cards, account and settings stay. Nothing is downloaded without a click. If the download fails, the version you have keeps running and you can click again. The version number is at the very bottom of the page.

**Good to know**

- The desktop app has its own board, separate from the one in your browser. An account or a backup connects them.
- If you have an older version that never shows the **Update** button, such as 1.0.0, install the [latest one](https://github.com/Fedik-True/applyboard/releases/latest) over it by hand, once.
- Updates come from the project on GitHub. Whoever can push to it decides what gets installed on your computer.
- On Linux the AppImage has to be in a folder you can write to, or it can't be replaced.
- Links to ads open in your usual browser.
- If you close the window while a form has unsaved text, the app asks first. Closing it a second time throws the text away.
- After you close the window, the app finishes sending the last changes to your account, for up to three seconds.

## 18. An account: the same cards everywhere

An account isn't required. With one, your cards and what you search for are the same on every computer where you sign in, and on the public page too. Everybody has their own account and sees only their own cards. Nothing is shared between accounts, not even when two people use the same computer.

![Creating an account](screenshots/account.png)

**Creating one.** Click the person icon, then **Create an account**. You need your e-mail address, a password of at least 10 characters, and an invitation code from whoever runs the app. A code works once, for 14 days. No confirmation e-mail comes; the account works right away.

**Cards from before.** If there are cards of your own on this device, the app offers to add them to the account. **Leave them apart** leaves them where they were, and you'll see them again after signing out. The examples are never added.

**How it keeps in step**

- A change is saved on the device at once and sent to the account a moment later. Changes from your other devices arrive by themselves while the app is open.
- Without a connection everything works as usual. The changes wait on the device and are sent later.
- If you change the same card on two computers, both changes are kept: a new note here and a new date there end up together. Only if you rewrite the same field in both places does one of them win.
- A card edited on one computer and deleted on another stays, so that your edit isn't lost.

Click the person icon to see whether everything is saved, or to use **Sync now**.

**Changing the password:** person icon → **Change password**.

**Forgotten password.** The app sends no e-mails. Ask whoever runs it for a code made for your address, then choose **I forgot my password** in the sign-in window. Your cards stay.

**Signing out** removes the account's cards from this device, so do it on a computer that isn't yours. They stay in the account. If some changes haven't been sent yet, the app says so first.

**Deleting the account** deletes it and all its cards from the server and can't be undone. Export a backup first if you want to keep them.

**If you run the app for others:** how to make invitation codes is in [accounts.md](accounts.md).

## 19. Where your data is

**Without an account** only on this device, in the browser or desktop app you're using. Your board isn't sent anywhere.

**With an account** on your devices and in the app's database in the EU (Supabase, Frankfurt). The connection is encrypted and other users can't get to your cards. Whoever runs the app can read the database, though, as with any service of this kind, so don't write passwords into notes.

**A job search**, if you start one, sends the search words to the job sites, and what you're looking for to the AI you chose (Anthropic, Google or OpenAI) together with the ads. Your cards aren't sent. Whether such texts may be used to improve models depends on the settings of your account with that service; with free accounts especially, it's worth a look.

**Checking for updates** in the desktop app asks GitHub for the newest version. It sends nothing about you or your cards.

Without an account it also means:

- Every address has its own board: what you add on `localhost` isn't on the public page, and the other way round. A backup moves it.
- Another browser or computer has its own board and starts with the examples again.
- Clearing the site's data deletes the board, and so does closing a private window. With an account, signing in again brings it back.
- Two tabs in the same browser stay in step.

## 20. When something goes wrong

| What you see | What to do |
| --- | --- |
| **Your changes aren't being saved** | The browser's storage is full or blocked. Export a backup before closing the page, then free up space or leave private mode. |
| **Your saved board couldn't be read** | Click **Download the old copy** and keep the file. Then import your last backup. |
| **Something went wrong** | Click **Reload**. The board is saved after every change. |
| A message under **Find jobs** | It says what's missing: the AI's program isn't installed or signed in, your account has reached its limit, or the place wasn't found. What you filled in stays saved, so **Refresh offers** tries again. |
| **Find jobs** isn't there at all | You're on the public page. The search works only in the desktop app, or in the project started on your computer. |
| The AI **isn't signed in with your … account** | Its program is signed in with an API key or a cloud project, which is billed per use. Click **Connect** next to the message and sign in with your own account. |
| The account has reached its limit | Wait until it resets, or choose another AI in **Find jobs**. |
| **Update** doesn't work | Check the connection and try again. If that doesn't help, download the new version by hand and install it over the old one; the cards stay. |
| The terminal can't be opened | Open one yourself, paste the command from the window and press Enter. |
| The server can't be reached | You're offline, or the database is asleep: a free one is paused after about a week without use, and whoever runs the app wakes it up. Your cards are safe on this device meanwhile. |
| The sign-in has expired | Sign out and in again. The cards in the account stay. |
| The invitation code isn't valid | It's been used, it's older than 14 days, or it was made for a different address. Ask for a new one. |
| A message while importing | It says what's wrong, and with which application. Your board hasn't been changed. |
