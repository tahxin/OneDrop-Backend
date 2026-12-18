# LifeLink Bangladesh — Backend

## Project name

`Assignment-10_CAT_0002` · Express + TypeScript API for the LifeLink blood donation platform.

## Purpose

This service provides authentication, donation-request workflow, user roles, site content, contact
messages, ImageBB avatar proxying, SSLCommerz funding and a hybrid medical chatbot for the LifeLink
frontend.

- **Live API:** `https://<backend-project>.vercel.app`
- **Live app:** `https://lifelink-bd.vercel.app` (replace after final deployment)
- **Client repository:** `https://github.com/<your-username>/Assignment-10_CAT_0002-frontend`
- **Server repository:** `https://github.com/<your-username>/Assignment-10_CAT_0002-backend`

## Key features

- BetterAuth with Mongo adapter, bearer JWT plugin and `jose` verification in Express middleware.
- Current role/status re-read from MongoDB so blocked users and role changes take effect immediately.
- Protected donation endpoints with owner/admin/volunteer checks and public request projection that
  hides requester contact details.
- Admin dashboard statistics, request charts, user role/status management, contact inbox and
  editable site content.
- ImageBB avatar upload proxy, SSLCommerz payment initiation/IPN/validation with sandbox fallback.
- Curated chatbot knowledge base with optional LLM proxy and a mandatory medical disclaimer.

## Admin credentials

Set these values in `.env` and run the seed script. Example:

```env
ADMIN_EMAIL=admin@lifelink.test
ADMIN_PASSWORD=Admin@12345
```

```powershell
npm.cmd run seed:admin
```

Never commit the real `.env` file.

## Setup

```powershell
npm.cmd install
Copy-Item .env.example .env
# Fill MONGODB_URI and BETTER_AUTH_SECRET at minimum
npm.cmd run dev
```

Health check: `http://localhost:5000/api/health`.

## Scripts

- `npm.cmd run dev` — `tsx watch` development server
- `npm.cmd run build` — TypeScript compile
- `npm.cmd run start` — run compiled server
- `npm.cmd run seed:admin` — create/promote the admin user
- `npm.cmd test` — Vitest unit tests

## Environment variables

See [`.env.example`](./.env.example). MongoDB, payment, storage and LLM credentials are server-side
only. `BETTER_AUTH_URL` must be the deployed API URL and `FRONTEND_URL` the deployed client URL.

## Main npm packages

`express`, `better-auth`, `@better-auth/mongo-adapter`, `mongodb`, `jose`, `zod`, `cors`, `helmet`,
`morgan`, `dotenv`, `typescript`, `tsx`, `vitest`, `supertest`.

## Vercel deployment

`api/index.ts` and `vercel.json` expose the Express app as a serverless function. Add all variables
from `.env.example` to the Vercel project, then verify `/api/health` and browser requests from the
deployed frontend.
