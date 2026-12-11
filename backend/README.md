# Suburb Experts CRM API

Node.js + Express + MongoDB Atlas. Serves the React Vite front end and receives
Meta and WhatsApp webhooks.

## Running it

```
cp .env.example .env      # then fill in the values
npm install
npm run seed              # groups, templates, settings, four users, sample data
npm run dev               # API on http://localhost:4000
npm run worker            # background worker, a second terminal
```

The worker is a separate process on purpose. The webhook answers Meta in
milliseconds and queues the work; the worker does the slow part. If they shared a
process, a slow database write would make Meta time out and retry, which is how
you get a storm of duplicate messages.

## Tests

```
npm run test:unit          # 73 tests, no database needed (52 logic + 11 wiring + 10 backup)
npm run test:integration   # 73 tests, needs a MongoDB
npm test                   # everything
```

The integration suite needs a real database because it tests things only a
database produces: unique indexes stopping duplicate webhook messages, atomic job
claiming, aggregation. Point it at one:

```
MONGODB_TEST_URI="mongodb://127.0.0.1:27017/crmtest" npm run test:integration
MONGODB_TEST_URI="<your Atlas connection string>"    npm run test:integration
```

With neither set it tries `mongodb-memory-server`, which downloads a mongod
binary on first use. If that download is blocked the suite says so and skips,
rather than passing quietly.

## Two decisions worth knowing about

**JWT sign-in replaced Office 365.** The earlier specification used Microsoft
Entra ID, and its stated security advantage was that we stored no passwords at
all. We now store bcrypt hashes, and offboarding is no longer one action in
Entra: removing someone is now a job in this application. `POST
/api/access/users/:id/revoke` ends their sessions immediately, because otherwise
an access token stays valid for up to 15 minutes after you remove them.

**Atlas M0 has no automated backups, so this application makes its own.** A daily
gzipped export of every collection, read back and verified, with retention and a
restore script. See Backups below. The remaining gap is off-site copying: nothing
here moves the files to different hardware, so losing the host loses the backups. Also note M0 is 500 *concurrent* connections, not 500 per hour, and
512 MB of storage. Storage is the real limit: raw webhook payloads would fill it
first, which is why `WebhookEvent` expires after 90 days.

## Backups

```
npm run backup                         one run, for cron
npm run restore -- <file>              dry run, changes nothing
npm run restore -- <file> --confirm    writes
```

The worker also queues one for 2am daily, so it works on a host without cron.

Every backup is decompressed and counted against the live database before it is
recorded as a success. A short or corrupt file is marked not verified, and
`npm run backup` exits non-zero so cron reports the failure rather than reporting
success forever.

`BACKUP_DIR` must be a mounted persistent disk. On Render the container
filesystem is replaced on every deploy, so a backup written beside the application
dies with the application. The service warns on start-up when it looks like that
has not been sorted out.

Restoring is a script and not a button on purpose. It prints what is in the file
against what is live, flags anything that would lose data, and changes nothing
without `--confirm`.

## Shape of it

```
src/
  app.js               the Express app, mounted routes, guards
  server.js            the listener
  config/db.js         one pooled connection, created once
  config/env.js        environment, with sensible development defaults
  models/index.js      20 collections
  middleware/          auth, permissions, audit, errors
  services/
    consent.js         the Spam Act control, no override
    scoring.js         lead scoring, weights add to 100
    whatsapp.js        Meta Cloud API calls
  routes/              one file per area of the CRM
  jobs/worker.js       the queue, in MongoDB rather than Redis
  scripts/seed.js      safe to run more than once
```

## Rules enforced by the server, not the interface

The front end hides things. The server refuses them. These are the ones that
matter, and each has a test:

- A marketing template cannot be sent to someone who has not opted in. Under the
  Spam Act 2003 each such message is a separate contravention.
- Outside WhatsApp's 24 hour window, only an approved template can be sent.
- A template Meta has not approved cannot be sent at all.
- A merge never restores marketing consent. The opt-out wins.
- Bulk actions write one audit row per record, not one for the batch.
- The Administrators group cannot have its access edited away, and you cannot
  remove yourself from it.
- Marking a lead Lost requires a reason.
- Deleting a contact is a soft delete.
- An unknown report filter operator excludes rows. A filter that silently matches
  everything is worse than an error, because the number looks plausible.
- The revenue plan can only be changed at `PATCH /api/revenue/plan`, by an
  administrator, and every change is audited. Settings refuses an attempt on it.
- The 24 hour window covers WhatsApp, Messenger and Instagram. Email and the web
  widget have no window.
- A reused refresh token revokes every session for that user and is audited. A
  valid signature on a dead token means a copy is in the wrong hands.
- A bad id or a missing field returns 400, not 500. The caller is told what they
  got wrong rather than that the server broke.
