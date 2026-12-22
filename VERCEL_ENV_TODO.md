# Vercel environment setup — API

The API repository is <https://github.com/tahxin/OneDrop-Backend>. It is deployed on Vercel.

The live backend `/api/health` responds `200` with `database: connected`. Push and redeploy the latest changes, then re-run the checks below.

Vercel env vars are configured, **except payment gateway credentials**:

- `STRIPE_SECRET_KEY` — recommended (SSLCommerz is not working right now)
- `SSLCOMMERZ_STORE_ID` — optional / legacy, still missing
- `SSLCOMMERZ_STORE_PASSWORD` — optional / legacy, still missing

Configured/expected values:

```env
MONGODB_URI=<configured in Vercel>
MONGODB_DB_NAME=onedrop
BETTER_AUTH_SECRET=<configured in Vercel>
BETTER_AUTH_URL=https://onedrop-backend.vercel.app
FRONTEND_URL=https://onedrop-hazel.vercel.app
IMAGEBB_API_KEY=<configured in Vercel>
STRIPE_SECRET_KEY=
SSLCOMMERZ_STORE_ID=
SSLCOMMERZ_STORE_PASSWORD=
SSLCOMMERZ_IS_SANDBOX=true
# LLM (optional): OpenAI-compatible chat completions endpoint.
# Gemini: LLM_API_URL=https://generativelanguage.googleapis.com/v1beta/openai/chat/completions
#         LLM_MODEL=gemini-3.1-flash-lite
# OpenRouter: LLM_API_URL=https://openrouter.ai/api/v1/chat/completions
#             LLM_MODEL=<a current free/paid model id>
LLM_API_URL=https://api.openai.com/v1/chat/completions
LLM_API_KEY=<configured in Vercel, if used>
LLM_MODEL=gpt-4o-mini
ADMIN_EMAIL=<configured in Vercel>
ADMIN_PASSWORD=<configured in Vercel>
```

Until a real gateway key (`STRIPE_SECRET_KEY`) or the legacy SSLCommerz credentials are added, the
funding flow uses the safe mock fallback.

Then redeploy and verify:

- [x] `GET /api/health` returns `200` with `database: connected` (recheck after redeploying).
- [ ] The deployed client can log in and restore sessions after reload.
- [ ] Role/status changes take effect immediately.
- [ ] Donation, funding, contact, upload, payment and chatbot endpoints work.
- [ ] No CORS, 404 or 504 errors appear in browser requests.
- [ ] The admin has been seeded with the production credentials.

## Personal MongoDB verification

Do this yourself after deployment:

- [ ] Confirm `MONGODB_URI` points to the intended MongoDB Atlas cluster and `MONGODB_DB_NAME` is `onedrop` (or your chosen name).
- [ ] Confirm the Atlas DB user and network/IP access rules allow the Vercel deployment to connect.
- [ ] Confirm collections/data are being created (users, sessions, donation requests, funds,
      contact messages, site content).
- [ ] Confirm the seeded admin account exists and can log in.
- [ ] Confirm no MongoDB credentials are committed to git or exposed to the client.

`Assignment-10_CAT_0002.md` stays in the repo until you explicitly ask to remove it.
