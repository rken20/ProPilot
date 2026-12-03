# The no-login demo

A copy of MyHomeSeller anyone can click through without an account, with a
made-up business (Sample Realty, Iloilo). It is the real app's pages, built with
`NEXT_PUBLIC_DEMO=1` and saved as plain files for Firebase Hosting. Nothing in it
reaches Supabase, Facebook, Google, Anthropic or an email service, and nothing a
visitor does is saved or sent.

## How it works

| File | What it does |
|---|---|
| `lib/demo.ts` | The `DEMO` switch. Off on the real site, so every demo branch is dead code there. |
| `demo/data.json` | The sample business, built from the real migrations by `packages/db-tests/scripts/demo-seed.ts`. |
| `demo/client.ts` | Stands in for the Supabase client on the server: answers queries from `data.json`, ignores writes. |
| `demo/browser.ts` | Stands in for the Supabase client in the browser: refuses uploads. |
| `demo/facebook.ts` | Answers the Graph API calls in `lib/meta.ts` with sample numbers. |
| `demo/layer.tsx` | The strip on every page, and the script that keeps saved pages linked and stops saves. |
| `demo/start.tsx` | The start page (`/` in the demo). |
| `scripts/demo-export.mjs` | Starts the demo build, follows every link from the start page and saves each page to `demo-out/`. |
| `/firebase.json`, `.github/workflows/demo.yml` | Hosting settings and the automatic deploy. |

## Run it on your machine

```bash
cd apps/web
pnpm demo:build                                   # the demo build
SITE_URL=http://localhost:5000 pnpm demo:export   # saves demo-out/
npx firebase-tools serve --only hosting           # from the repo root
```

After changing the schema or the sample business, rebuild the data:

```bash
cd packages/db-tests && node scripts/demo-seed.ts
```

## Deploying

`.github/workflows/demo.yml` builds and deploys on every push to `main` and every
Monday. It is skipped until the repository has both:

- the **variable** `FIREBASE_PROJECT_ID`: the Firebase project's ID;
- the **secret** `FIREBASE_SERVICE_ACCOUNT`: a JSON key for a service account
  with the roles *Firebase Hosting Admin* and *API Keys Viewer*.

The demo is then at `https://<project id>.web.app`.

## When adding a feature

A page that reads a new table shows it empty in the demo until `demo-seed.ts`
adds sample rows. A new outside service (an API called with `fetch`) needs a
`DEMO` branch so the demo never calls it.
