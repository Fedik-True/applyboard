# Accounts and the server

For whoever runs applyboard for themselves and a few others. Using an account is described in the [user guide](instruction.md#18-an-account-the-same-cards-everywhere).

Accounts are kept in [Supabase](https://supabase.com): sign-in, one table of cards, and one function for invitations. The free plan is enough for a few people. Everybody has their own account, yourself included, and nobody sees anybody else's cards in the app.

**Contents:** [Inviting someone](#inviting-someone) · [A forgotten password](#a-forgotten-password) · [Removing someone](#removing-someone) · [What the database holds](#what-the-database-holds) · [Good to know](#good-to-know) · [Setting up your own](#setting-up-your-own) · [Testing locally](#testing-locally)

## Inviting someone

Everybody needs a code to create an account, and so do you for your own. Open the project on supabase.com → **SQL Editor** and run:

```sql
select private.new_invite();
```

The result is the code to send, in the form `XXXX-XXXX-XXXX-XXXX-XXXX`. It works once, for 14 days, for any address. The database keeps only its hash, so it can't be shown again; if it gets lost, make another.

Then send the person:

1. the [latest version of the app](https://github.com/Fedik-True/applyboard/releases/latest),
2. the code,
3. the [user guide](instruction.md) ([slovensky](instruction_sk.md)), which starts with the first steps.

They choose their own password, and you never see it. For the job search they also sign in to an AI with an account of their own; yours isn't involved.

To cancel every code nobody has used yet:

```sql
delete from public.invites where used_at is null;
```

## A forgotten password

The app sends no e-mails. A code made for one address also sets a new password for it:

```sql
select private.new_invite('friend@example.com');
```

The person chooses **I forgot my password** in the sign-in window and fills in the code. Give it only to the person the address belongs to: it opens their account. A code made without an address can't change anybody's password.

## Removing someone

People can delete their own account in the app. You can do it on supabase.com under **Authentication → Users**. Either way their cards are deleted from the database with the account, and that can't be undone.

## What the database holds

| Table | What's in it | Who can get to it |
| --- | --- | --- |
| `items` | One row for each card and one for the saved job search | only the account it belongs to |
| `members` | Who has been let in by an invitation | each account sees only itself |
| `invites` | Hashes of invitation codes, and until when they're valid | nobody; only the `account` function |

These rules are in the database itself (row level security, in `supabase/migrations`), so they hold even for a changed copy of the app. A deleted card leaves only a note that it was deleted, without its contents, so that other devices learn about it.

The rules don't apply to you as the owner of the project: on supabase.com you can open every table. The cards aren't encrypted end to end, and the user guide says so to everybody who signs up.

The `account` function (`supabase/functions/account`) does what needs more rights than the app has: signing up with a code, setting a forgotten password, and deleting an account.

## Good to know

- A free project is paused after about a week without use. The app keeps working on each device and syncs once the project is restored (supabase.com → the project → **Restore**). It can be restored this way for 90 days.
- The free plan makes no backups. Every signed-in device has a full copy of its own cards, and the app exports backups from the menu.
- Signing up without an invitation through Supabase directly gives an account that can't store anything. To close that door as well, switch off **Authentication → Sign In / Providers → Allow new users to sign up**; invitations keep working.

## Setting up your own

Only needed if you want a server of your own, for example for a fork.

1. Create a project on supabase.com.
2. `npx supabase login`, `npx supabase link --project-ref <ref>`, `npx supabase db push`
3. `npx supabase functions deploy account --no-verify-jwt` (the function does its own checks)
4. Copy `.env.example` to `.env` and fill in the project's URL and publishable key. Both are public by design: they're part of every copy of the app. Never put the secret key there.
5. `.env` isn't in the repository. For releases and the web page, GitHub takes the same two values from **Settings → Secrets and variables → Actions**: `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY`. Without them a release stops with an error, because the update would take accounts away.
6. A fork also has to look for updates in its own releases: change `owner` and `repo` in `electron-builder.yml`.

The `supabase` folder holds only the empty tables, their rules and the function. Nobody's cards, addresses or invitations are in the repository; they exist only in the database.

## Testing locally

`npx supabase start` (needs Docker), then `npm run test:accounts`. The tests make their own accounts in the local database and never touch the real one.
