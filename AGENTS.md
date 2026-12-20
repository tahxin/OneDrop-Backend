# OneDrop API agent rules

- The API is the Express + TypeScript service in the independent repository
  <https://github.com/tahxin/OneDrop-Backend>.
- Use `npm.cmd` / `npx.cmd` on Windows; PowerShell blocks `npm.ps1`.
- Keep the modular pattern: routes declare paths and guards, services own business logic, and shared
  infrastructure stays in dedicated folders.
- BetterAuth's handler must remain mounted before `express.json()`.
- Verify bearer JWTs with `jose`, then re-read the current user's role and status from MongoDB.
  Never trust a role embedded only in the token.
- Keep donation transitions to `pending -> inprogress -> done|canceled`.
- Preserve ownership rules: donors manage their own requests; admins manage all; volunteers get
  view/filter plus status update only.
- Block self-donation on the server even if the client also prevents it.
- Never expose requester contact details in public donation responses.
- MongoDB, BetterAuth, ImageBB, SSLCommerz and LLM credentials belong only in `.env` and Vercel
  project settings. Never commit `.env`.
- Add chatbot replies with the healthcare-professional disclaimer unchanged.
- Vitest must only discover `src/**/*.test.ts`; compiled `dist/**` output is excluded.
- Read `../AGENTS.md` for workspace-wide rules and `PLAN.md` for the implementation sequence.
- Vercel env vars are configured except `SSLCOMMERZ_STORE_ID` and `SSLCOMMERZ_STORE_PASSWORD`.
  Keep `VERCEL_ENV_TODO.md` and the README warning updated until those are added (if needed),
  MongoDB is personally verified, and production checks pass.
- The project owner must personally verify MongoDB Atlas after env setup; keep that reminder visible.
- Never delete `Assignment-10_CAT_0002.md` without the user's explicit permission.
- Do not change the wording or requirements in `Assignment-10_CAT_0002.md`; formatting-only edits
  are allowed.
