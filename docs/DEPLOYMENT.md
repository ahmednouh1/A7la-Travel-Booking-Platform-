# Deploying A7la Travel (optional cloud bonus)

Backend on **Render**, frontend on **Vercel**, database stays on **MongoDB Atlas**.

> Project rule (section 7.3): a team that claims the deployment bonus is evaluated **only on the deployed
> version**. Test everything online before telling the TA.

## How it works

The browser only talks to the website's own address. Every request to `/api/...` on the website is forwarded
by Next.js (`frontend/next.config.ts` rewrites) to the backend. So the httpOnly login cookie belongs to the
website's domain, which the server-rendered pages and `proxy.ts` need. The Next.js server itself calls the
backend directly through `API_URL`.

## 1. Backend on Render

New → **Web Service** → connect the GitHub repo, branch `main`.

| Setting | Value |
|---|---|
| Root directory | `backend` |
| Build command | `npm install && npm run build && node scripts/eval/eval.mjs kit 2026-12-19` |
| Start command | `node dist/main` |

The `kit` step copies the seeded pictures into `backend/uploads` (it does not touch the database).

**Environment variables** (copy the values from the team's `backend/.env`; never paste them in a chat):

| Name | Value |
|---|---|
| `MONGODB_URI` | same as `backend/.env` |
| `JWT_SECRET` | same as `backend/.env` |
| `STRIPE_SECRET_KEY` | same as `backend/.env` |
| `STRIPE_WEBHOOK_SECRET` | the **new** secret from step 3 (not the `stripe listen` one) |
| `FXRATES_API_KEY` | same as `backend/.env` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | same as `backend/.env` (optional) |
| `BREVO_API_KEY` | needed on hosts that block SMTP, like Railway's trial plan: a Brevo API key; `MAIL_FROM` must use a sender verified in Brevo |
| `MAIL_RELAY_URL`, `MAIL_RELAY_SECRET` | the simplest fix when the host blocks SMTP: `MAIL_RELAY_URL=https://<vercel site>/internal/mail` and a long random `MAIL_RELAY_SECRET`. The **Vercel** project then needs the same `MAIL_RELAY_SECRET` plus `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`; Vercel sends the emails through Gmail |
| `FLIGHT_HOLD_DURATION_MINUTES`, `HOTEL_HOLD_DURATION_MINUTES` | `10` |
| `NODE_ENV` | `production` |
| `FRONTEND_URL` | `https://<your-site>.vercel.app` (no trailing slash) |

Do not set `PORT`; Render sets it. Free instances sleep after ~15 minutes without traffic (first request
then takes up to a minute): use the Starter plan for the evaluation, or open the site a few minutes before.

**MongoDB Atlas → Network Access:** allow `0.0.0.0/0` (Render's outgoing address changes).

## 2. Frontend on Vercel

Import the repo, root directory `frontend`, framework Next.js. Environment variables:

| Name | Value |
|---|---|
| `NEXT_PUBLIC_API_URL` | `/api` |
| `API_URL` | `https://<your-backend>.onrender.com/api` |

Redeploy after changing them (`NEXT_PUBLIC_*` values are built into the site).
Then put the final Vercel address into Render's `FRONTEND_URL` and redeploy the backend.

## 3. Stripe webhook

Stripe dashboard (test mode) → Developers → Webhooks → **Add endpoint**:

- URL: `https://<your-backend>.onrender.com/api/payments/webhook`
- Events: `payment_intent.succeeded`, `payment_intent.payment_failed`, `payment_intent.canceled`, `charge.refunded`

Copy its **signing secret** into Render as `STRIPE_WEBHOOK_SECRET`. Without it, payments stay "Pending payment".

## 4. Check before the evaluation

- Log in, open "My itineraries" and "My flight bookings" (proves the cookie works on the server pages).
- Book and pay a flight with `4242 4242 4242 4242` → status becomes **Confirmed**; cancel → refund shown.
- Pictures load on a hotel page and a blog post.
- The deployed site and a local copy share the same database: stop the local app during the evaluation.
