# Vercel environment setup — API

The API repository is <https://github.com/tahxin/OneDrop-Backend>. It is deployed on Vercel, but its
environment variables have **not** been added yet.

Add every variable from `.env.example` in the backend Vercel project:

```env
MONGODB_URI=
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=https://<confirmed-backend-domain>.vercel.app
FRONTEND_URL=https://onedrop-hazel.vercel.app
IMAGEBB_API_KEY=
SSLCOMMERZ_STORE_ID=
SSLCOMMERZ_STORE_PASSWORD=
SSLCOMMERZ_IS_SANDBOX=true
LLM_API_KEY=
LLM_MODEL=gpt-4o-mini
ADMIN_EMAIL=
ADMIN_PASSWORD=
```

Then redeploy and verify:

- [ ] `GET /api/health` succeeds.
- [ ] The deployed client can log in and restore sessions after reload.
- [ ] Role/status changes take effect immediately.
- [ ] Donation, funding, contact, upload, payment and chatbot endpoints work.
- [ ] No CORS, 404 or 504 errors appear in browser requests.
- [ ] The admin has been seeded with the production credentials.
