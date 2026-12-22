# OneDrop API — detailed implementation plan

This plan records the build sequence for `backend/`, the Express API in the independent repository
<https://github.com/tahxin/OneDrop-Backend>.

Legend: `[x]` implemented, `[ ]` pending.

## 1. Bootstrap and conventions

- [x] Use Express with TypeScript in a modular feature structure.
- [x] Keep route, controller/service, model and test concerns separated by module.
- [x] Use `npm.cmd` on Windows.
- [x] Add `.env.example` with keys only and never commit a real `.env`.
- [x] Add a build script that compiles `src/**/*.ts` to `dist`.
- [x] Add Vitest with `src/**/*.test.ts` only and exclude `dist/**`.

## 2. Infrastructure and health

- [x] Load environment variables at startup.
- [x] Add `/api/health` for deployment verification.
- [x] Add centralized error handling and consistent JSON errors.
- [x] Add `helmet`, `cors` and `morgan`.
- [x] Connect to MongoDB Atlas through `MONGODB_URI` from the environment.
- [x] Expose the Express app through `api/index.ts` and `vercel.json` for Vercel serverless.

## 3. Authentication and guards

- [x] Configure BetterAuth with the Mongo adapter.
- [x] Enable `bearer()` and `jwt()` plugins.
- [x] Keep the BetterAuth handler before `express.json()`.
- [x] Verify bearer JWTs with `jose` and `BETTER_AUTH_SECRET`.
- [x] Re-read the user's current role/status from MongoDB on every protected request.
- [x] Guard routes by authentication, active status and role.
- [x] Do not add email verification, forgot password, reset password or social login.
- [x] Add an admin seed script driven by `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

## 4. Donation request module

- [x] Define the donation request schema with requester/recipient fields and status.
- [x] Default status to `pending`.
- [x] Enforce `pending -> inprogress -> done|canceled` transitions and reject direct
      `PATCH /api/donation-requests/:id/status` updates for pending requests (pending requests start
      only when a donor confirms on the details page).
- [x] Allow owner/admin editing and deletion.
- [x] Allow any active signed-in user to view request details.
- [x] Allow claiming a request and block self-donation.
- [x] Add optional donor information when status becomes `inprogress`.
- [x] Hide requester contact fields in public responses.
- [x] Add blood group, district and upazila filters.
- [x] Add `donated-by-me` query support.
- [x] Cover permission and projection behavior with Vitest.

## 5. Admin and volunteer modules

- [x] Add dashboard stats: donor count, funding total and request count.
- [x] Add chart datasets for daily/weekly/monthly requests.
- [x] Add user list with status/role filters and block/unblock/role actions.
- [x] Add admin request management across all users.
- [x] Allow volunteers to view/filter all requests and update status only.
- [x] Keep destructive request actions restricted to owners and admins.

## 6. Content, contact and upload modules

- [x] Add public site content with editable admin fields and safe defaults.
- [x] Rebrand default hero/content copy to OneDrop.
- [x] Add public contact-message submission.
- [x] Add admin contact inbox listing.
- [x] Add an ImageBB avatar proxy so the API key never reaches the client.

## 7. Funding module

- [x] Add SSLCommerz payment initialization.
- [x] Return `{ url, transactionId, mocked }` for the client redirect.
- [x] Add IPN handling and validation endpoints.
- [x] Persist successful funding records with supporter name, amount and date.
- [x] Make funding history publicly readable.
- [x] Keep a sandbox mock fallback until real keys are supplied.

## 8. Chatbot module

- [x] Build a curated blood-donation knowledge base.
- [x] Add an optional LLM proxy using `LLM_API_KEY` and `LLM_MODEL`.
- [x] Return relevant, easy-to-understand answers.
- [x] Always append the healthcare-professional disclaimer.

## 9. Documentation and verification

- [x] Write `README.md` with name, purpose, features, packages and deployment notes.
- [x] Add `AGENTS.md` for API development rules.
- [x] Add `VERCEL_ENV_TODO.md` for the pending Vercel configuration.
- [x] Format the assignment brief without changing its text.
- [x] Run `npm.cmd run build` successfully.
- [x] Run `npm.cmd test` successfully (3 test files, 12 passing tests).
- [x] Commit atomic changes with descriptive messages.

## 10. Deployment completion (pending)

- [~] Add environment variables to the backend Vercel project for
      <https://onedrop-backend.vercel.app/>. Done except `SSLCOMMERZ_STORE_ID` and
      `SSLCOMMERZ_STORE_PASSWORD`.
- [ ] Redeploy the backend and verify `GET /api/health`.
- [ ] Seed the admin against the same MongoDB Atlas database.
- [ ] Personally verify MongoDB Atlas: correct URI/database, network/user access, collections,
      seeded admin, and live read/write activity.
- [ ] Verify authentication, role guards and all flows from the deployed client.
- [ ] Confirm there are no CORS, 404 or 504 errors.
- [ ] Push final commits to <https://github.com/tahxin/OneDrop-Backend> after the environment is ready.
- [ ] Delete `Assignment-10_CAT_0002.md` only if the user explicitly gives permission.
