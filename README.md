# BidPH — Philippine Online Auction Marketplace

A Philippine auction marketplace for local finds: browse live lots, place bids in
whole pesos, watch bids land live, and win the good stuff.

**Production:** https://bidph.vercel.app

---

## Stack

| Layer | Choice |
|---|---|
| Frontend | React 19 + TypeScript + Vite 8 |
| Styling | Tailwind CSS + a hand-written design system (`src/index.css`) — Fraunces + DM Sans |
| 3D | Three.js hero vitrine (lazy-loaded `src/components/Hero3D.tsx`) |
| Database / Auth / Realtime | **Supabase** (Postgres + Row Level Security + GoTrue + Realtime + Storage) |
| Hosting | **Vercel** (GitHub-connected, auto-deploy on push to `master`) |

### Supabase project

- Project: **BidPH**
- Ref: `qjxlnmqdsceqyvrmsaut`
- Region: `ap-northeast-1`
- URL: https://qjxlnmqdsceqyvrmsaut.supabase.co

The database schema, RLS policies and the atomic `place_bid` RPC live in
[`supabase/schema.sql`](supabase/schema.sql). The auth configuration that the
hosted project runs with is declared in [`supabase/config.toml`](supabase/config.toml).

---

## Running locally

```bash
npm install
cp .env.example .env.local     # then fill in your Supabase URL + publishable key
npm run dev
```

`.env.local` is git-ignored. Required variables:

| Variable | Purpose |
|---|---|
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Supabase publishable (anon) key — safe for browsers |
| `VITE_BACKEND_MODE` | `supabase` (real backend) or `stub` (offline fixture mode) |

`src/lib/supabase-backend.ts` implements the `@appdeploy/client` contract on top of
Supabase, so the same React code runs against either backend. `vite.config.ts`
picks the implementation at build time:

- `VITE_BACKEND_MODE=supabase` → `src/lib/supabase-backend.ts` (real Supabase)
- `VITE_BACKEND_MODE=stub` or `APPDEPLOY_LOCAL_STUB=1` → `src/stubs/appdeploy-client.ts` (offline fixtures)

The AppDeploy runtime injects its own `@appdeploy/client`; it is intentionally not
an ordinary npm dependency, so it is never bundled here.

## Checks

```bash
npx tsc --noEmit     # type check
npm test             # vitest suite
npm run build        # production bundle into dist/
```

---

## Deploying to Vercel

The repo is connected to the Vercel project `bidph` (team `davids-projects-1c3cc985`),
so **every push to `master` deploys automatically**.

- Production alias: https://bidph.vercel.app
- Team alias: https://bidph-davids-projects-1c3cc985.vercel.app
- Build settings live in [`vercel.json`](vercel.json) (`vite` → `npm run build` → `dist`).

Project environment variables (set in Vercel, not in the repo):

```
VITE_SUPABASE_URL=https://qjxlnmqdsceqyvrmsaut.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable key>
VITE_BACKEND_MODE=supabase
```

They are exposed to the browser at build time by design — only the **publishable**
key belongs in a client bundle. Never put the service-role key in `VITE_*`.

Manual deploy:

```bash
vercel deploy --prod --yes
```

---

## Sign-in and redirect URIs

BidPH uses **Supabase Auth** with the **Google** provider (and passwordless email links).

Supabase proxies the OAuth callback, so Google's authorized redirect URI is the
Supabase callback:

```
https://qjxlnmqdsceqyvrmsaut.supabase.co/auth/v1/callback
```

The application URL is returned to by Supabase, which validates it against the
hosted project's redirect allow-list:

```
site_url                  = https://bidph.vercel.app
additional_redirect_urls  = https://bidph.vercel.app
                           https://bidph-davids-projects-1c3cc985.vercel.app
                           https://*.vercel.app
                           http://127.0.0.1:5199
                           http://localhost:5199
```

Apply or update that allow-list with:

```bash
supabase config push --project-ref qjxlnmqdsceqyvrmsaut
```

---

## Demo accounts

Seeded for review only — change or remove them before using this project for real.

| Role | Email | Password |
|---|---|---|
| Seller | `demo.seller@bidph.ph` | `BidPH-Demo-2026!` |
| Buyer | `demo.buyer@bidph.ph` | `BidPH-Demo-2026!` |

---

## Scope

Online payment processing, wallet deposits and wallet balances are intentionally
excluded. SMS notifications use the `send-sms` Edge Function in
[`supabase/functions/send-sms`](supabase/functions/send-sms), which must be deployed
separately with its provider secrets.
