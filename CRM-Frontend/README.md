# Suburb Experts CRM, front end

React, Vite and Tailwind. Sixteen pages, five permission groups.

Ported from the single file prototype that was signed off, and the port is
verified: the same 201 assertions that passed against the prototype pass against
this build.

## Running it

```
npm install
npm run dev        # http://localhost:5173
```

The dev server proxies `/api` to `http://localhost:4000`, so start the backend in
another terminal:

```
cd ../backend && npm run dev
cd ../backend && npm run worker    # a third terminal, for the queue and backups
```

Because the proxy makes `/api` same origin, no component deals with CORS and
nothing branches on environment.

## Building and deploying

```
npm run build      # to dist/
npm run preview    # serve dist/ locally
npm run deploy     # build, then firebase deploy --only hosting
```

`firebase.json` rewrites everything to `index.html`, so a deep link into a page
works on a refresh. JS and CSS are cached for a year because Vite fingerprints
them; `index.html` is never cached, which is what makes a deploy take effect.

For a Firebase build there is no proxy, so set `VITE_API_BASE` to the Render URL
and add that Firebase origin to `CORS_ORIGIN` on the backend.

## Layout

```
src/
  data/seed.js        the seeded records the screens read from
  lib/                format, permissions, scoring, plan, revenue, contacts
      api.js          the one place that talks to the backend
      cloudinary.js   browser to Cloudinary uploads
  components/         ui, modals, chrome, conversation, ChangeLog
  pages/              one file per screen, 18 in total
  App.jsx             routing, permission gate, shared state
```

The folders are a dependency order, not a filing preference. `data` depends on
nothing, `lib` may use `data`, `components` may use both, `pages` may use all
three, and only `App` composes pages. Nothing imports upwards. That rule is what
keeps the import graph free of cycles, and it is checked by the extractor that
produced these files.

## Tokens

Access and refresh tokens are held in memory, not in `localStorage`. Anything in
`localStorage` is readable by any script that reaches the page, and this
application holds people's financial positions. The cost is a sign-in after a
hard refresh until the refresh call completes.

## Images

Uploads go straight from the browser to Cloudinary and only the URL is stored.
A photograph never touches the Render instance or the 512 MB Atlas tier. The
unsigned preset is public by design; put the size and format limits on the preset
in Cloudinary, not in this code.

## Tests

```
npx esbuild src/test-entry.js --bundle --format=cjs --jsx=transform \
  --loader:.js=jsx --external:react --external:react-dom --outfile=bundle.cjs

node ../crm-frontend-test.js bundle.cjs   # 201, the workspace
node ../crm-auth-test.js      bundle.cjs   # 35, sign-in and live data
```

The suite runs against the bundle rather than the source, so it exercises what a
browser would load.

**A clean build proves less than it looks.** During this port `vite build`
succeeded twice while the application was broken, because esbuild treats an
unknown identifier as a global and emits the bundle anyway. Both faults, a
missing `mins` and a missing `useToast`, only appeared when the app was rendered.
Run the suite, not just the build.

## Sign-in and where the records come from

The application root is a gate with four states.

| State | When | What you see |
|---|---|---|
| Loading | Asking the API whether it is there | A word, briefly |
| Sign in | The API answered | Email and password, with sign-up |
| Live | Signed in | Records from MongoDB |
| Sample | The API is not reachable and you chose to look around | Seeded records, with a warning on every screen |

Sample mode is never silent and never automatic. It has to be chosen, it only
appears when the backend is down, and a strip across the top says the records are
made up and nothing is being saved. A demo that looks like the real system is how
somebody ends up quoting a client a number that came from a seed file.

`src/lib/live.js` loads the workspace once after sign-in rather than each page
fetching for itself, so a screen never renders half its data. Each request is
independent: the audit trail being refused for a buyers agent does not stop the
inbox, and the banner names what did not load and why.

`src/lib/adapt.js` translates API documents into the shapes the screens already
read, so closing this did not mean rewriting eighteen pages.

## Responsive layout

Every responsive class is a container query, not a viewport query, and the
application shell is the container. The device preview therefore moves the
layout and not just the behaviour.

Container breakpoints are set to the same pixel values as the viewport ones
(640, 768, 1024, 1280). The plugin's defaults are much smaller, so renaming
`md:` to `@md:` without setting them would have quietly changed every breakpoint
while looking like it worked.

## What is not covered

- **No real browser and no real phone.** Everything here is jsdom, and container
  queries do not compute in jsdom, so the responsive fix is verified by reading
  the compiled stylesheet rather than by watching a layout move. Open it in
  Chrome and resize before signing off a breakpoint.
- **No screen reader.** The modals have no `role="dialog"` and no focus trap.
- **The API contract is assumed.** The sign-in tests stub `fetch`. They prove
  what the client does, not that the backend replies with what the client
  expects. That needs both halves running together.
