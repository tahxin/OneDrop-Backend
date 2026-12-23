# OneDrop — API

> **Assignment-10_CAT_0002 · Express + TypeScript backend**

## Project name

**OneDrop** — the Express/BetterAuth API for the OneDrop blood donation platform.

## Purpose

This service provides authentication, donation-request workflow, user roles, site content, contact
messages, ImageBB avatar proxying, Stripe/SSLCommerz funding and a hybrid medical chatbot for the client.

- **Live app:** <https://onedrop-hazel.vercel.app/>
- **Live API:** <https://onedrop-backend.vercel.app/>
- **Client repository:** <https://github.com/tahxin/OneDrop>
- **Server repository:** <https://github.com/tahxin/OneDrop-Backend>

## Key features

- BetterAuth with Mongo adapter, bearer JWT plugin and `jose` verification in Express middleware.
- Current role/status re-read from MongoDB so blocked users and role changes take effect immediately.
- Protected donation endpoints with owner/admin/volunteer checks and public request projection that
  hides requester contact details. Any active signed-in user can view request details; pending
  requests move to `inprogress` only when a donor confirms on the details page, and
  `PATCH /api/donation-requests/:id/status` rejects pending-status edits.
- Admin dashboard statistics, request charts, user role/status management, contact inbox and
  editable site content.
- ImageBB avatar upload proxy, Stripe Checkout (recommended) and SSLCommerz payment initiation/validation with safe mock fallback.
- Curated chatbot knowledge base with optional LLM proxy and a mandatory medical disclaimer.

## Admin credentials

Set these values in `.env` and run the seed script. Development example:

```env
ADMIN_EMAIL=admin@onedrop.test
ADMIN_PASSWORD=Admin@12345
```

```powershell
npm.cmd run seed:admin
```

Never commit the real `.env` file or production credentials.

**Deployment note:** MongoDB Atlas and production deployment checks have been personally verified
by the project owner.

## Setup

```powershell
npm.cmd install
Copy-Item .env.example .env
# Fill MONGODB_URI and BETTER_AUTH_SECRET at minimum
npm.cmd run dev
```

Health check: <http://localhost:5000/api/health>.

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

## Related documentation

- [API implementation plan](./PLAN.md)
- [API agent rules](./AGENTS.md)
- [Client README](../frontend/README.md)
- [Workspace overview](../README.md)

The assignment brief is retained intentionally in `Assignment-10_CAT_0002.md`. It may be deleted
only with your explicit permission after the project is finished.
