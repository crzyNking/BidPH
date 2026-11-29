# BidPH — Philippine Online Auction Marketplace

This is a downloadable source package assembled from the latest saved AppDeploy project `bidph-9htkfo`.

## Project contents

- `src/App.tsx` — React + TypeScript marketplace interface and client-side workflows
- `src/index.css` — responsive marketplace styling
- `src/main.tsx` — React entry point
- `backend/index.ts` — auction API, persistent records, bid validation, moderation and auction-close handler
- `backend/realtime.ts` and `backend/realtime-subscribers.ts` — WebSocket connection cleanup and live auction subscriptions
- `cron.json` — five-minute auction close sweep
- `appdeploy.auth-login.json` — Google and passwordless email-link login settings
- `tests/tests.json` — AppDeploy QA coverage suite
- Vite, TypeScript, Tailwind and PostCSS configuration

## Open the project

1. Extract the ZIP file.
2. Open the `BidPH-source` folder in Visual Studio Code.
3. Review the project files and `package.json` for the toolchain and dependencies.

## Important: AppDeploy runtime dependencies

This project uses `@appdeploy/client` in the frontend and `@appdeploy/sdk` in the backend. AppDeploy injects these SDKs into its hosted runtime; they are intentionally not listed as ordinary npm dependencies. As a result, this archive is the source package, but it is **not a fully standalone local deployment** that will run with `npm install` alone.

To run BidPH outside AppDeploy, replace the AppDeploy integration points with your own authentication, database, object storage, notification and WebSocket services, and implement a scheduler for auction closing. The backend uses AppDeploy's persistent database and transaction APIs, not a local SQLite database.

## Authentication and payment scope

The configured providers are Google and passwordless email-link sign-in. Native email/password registration is not implemented by the selected AppDeploy authentication provider. Online payment processing, wallet deposits and wallet balances are intentionally excluded.

## Deployed application

- App name: BidPH
- App ID: `bidph-9htkfo`
- Live URL: https://bidph-9htkfo.v2.appdeploy.ai/
