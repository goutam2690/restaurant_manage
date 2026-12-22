# DineFlow – Smart Restaurant QR Ordering & Management

Customers scan a table QR code, browse the menu, order, and pay online (Razorpay) or at the counter. Managers run live orders and the tables. The kitchen works from a real-time display, and admins manage everything with analytics and exports.

| Part | Stack |
| --- | --- |
| `backend/` | Node.js, Express 5 (MVC), Prisma 6, MySQL/MariaDB, Socket.IO, Razorpay, Zod, JWT + httpOnly refresh cookie, PDFKit, ExcelJS |
| `frontend/` | Next.js 16 (App Router, JavaScript only), Tailwind CSS v4, shadcn/ui (Base UI), Zustand, React Hook Form + Zod, Recharts, socket.io-client |
| `docs/ARCHITECTURE.md` | Architecture and ER diagrams, order and payment lifecycles, API and socket event reference |

## Portals

| URL | Who | Demo login (from the seed) |
| --- | --- | --- |
| `/menu?table=<token>` | Customer (no login; the QR token identifies the table) | Scan a QR, or copy a URL that `npm run db:seed` prints |
| `/admin` | Admin | `admin@dineflow.com` / `Admin@123` |
| `/manager` | Branch manager | `manager@dineflow.com` / `Manager@123` |
| `/kitchen` | Kitchen staff (KDS) | `kitchen@dineflow.com` / `Kitchen@123` |

Change these passwords right after the first login on any shared machine.

## Local setup (Windows + XAMPP, no Docker)

You need Node.js 20.19+ (22 LTS recommended) and XAMPP with MySQL/MariaDB running on port 3306.

```bash
# 1. Create the database (XAMPP default user root, no password)
mysql -u root -e "CREATE DATABASE IF NOT EXISTS dineflow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"

# 2. Backend
cd backend
cp .env.example .env          # then set the three JWT_* secrets (see the command in the file)
npm install
npm run db:deploy             # apply the Prisma migrations
npm run db:seed               # roles, demo users, restaurant, branch, 10 tables, menu, coupon WELCOME10
npm run dev                   # http://localhost:5000  (GET /api/health)

# 3. Frontend (new terminal)
cd frontend
cp .env.example .env.local    # NEXT_PUBLIC_API_URL=http://localhost:5000
npm install
npm run dev                   # http://localhost:3000
```

The seed prints one menu URL per table, for example `http://localhost:3000/menu?table=…`. Open one of them to act as a customer at that table. Run the seed again at any time: it re-creates the roles and demo users but skips the sample restaurant if one exists.

Other database scripts:
- `npm run db:migrate`: create a new migration during development.
- `npm run db:reset`: **drops and recreates** the `dineflow` database.

## Environment variables

### `backend/.env`

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | `mysql://USER:PASSWORD@HOST:3306/dineflow` |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_CUSTOMER_SECRET` | yes | Long random strings, a different one for each |
| `JWT_ACCESS_EXPIRES`, `REFRESH_TOKEN_DAYS` | no | Default to `15m` and `7` |
| `PORT`, `CORS_ORIGINS`, `FRONTEND_URL`, `API_PUBLIC_URL` | yes | `FRONTEND_URL` is encoded into every QR code, so set it to the public site URL before printing QR codes |
| `COOKIE_SECURE` | prod | `true` behind HTTPS |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | for online payments | Razorpay dashboard → API Keys |
| `RAZORPAY_WEBHOOK_SECRET` | for online payments | Secret you choose when creating the webhook |
| `PAYMENT_MOCK_MODE` | dev only | `true` simulates payments when no Razorpay keys are set. Ignored in production |
| `CLOUDINARY_*` | no | Image uploads go to Cloudinary when set; otherwise to `backend/uploads/` |
| `SMTP_*` | no | Password-reset emails; without SMTP the reset link is printed to the API console |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | no | Admin account created by the seed |

### `frontend/.env.local`

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | Base URL of the API, used for REST and Socket.IO. This is the only frontend variable. The frontend never holds secrets; it receives only the public Razorpay key ID from `GET /api/payments/config`. |

## Payments

**Online (Razorpay):**
1. The server prices the cart itself from the database and creates the order as `PAYMENT_PENDING`. Managers and the kitchen cannot see it yet.
2. The server creates a Razorpay order for that exact amount.
3. Razorpay Checkout collects UPI, card, net-banking or wallet payment.
4. The API verifies the HMAC signature and fetches the payment from Razorpay, then marks the order `PLACED` + `PAID`. This step is idempotent.
5. A failed or cancelled payment keeps the order unpaid, and the customer can retry. Abandoned online orders expire after 30 minutes.

**Pay at counter:** the order goes to the manager immediately as `PLACED` with payment `PENDING`. The manager records the cash collection, and an order cannot be completed until it is paid.

**Webhook** (strongly recommended in production):
1. In the Razorpay dashboard, add a webhook for `https://<api-host>/api/payments/webhook`.
2. Subscribe it to `payment.captured`, `payment.failed`, `order.paid` and `refund.processed`.
3. Put the secret you chose into `RAZORPAY_WEBHOOK_SECRET`.

The API rejects requests with a bad signature and ignores duplicate deliveries (deduplicated by event ID).

To test with Razorpay test mode, put your `rzp_test_…` keys in `backend/.env`, set `PAYMENT_MOCK_MODE=false`, restart the API and pay with the Razorpay test cards or UPI IDs. To receive webhooks locally, expose port 5000 with a tunnel such as ngrok.

> **Verification status:** the Razorpay integration has **not** been exercised against real Razorpay servers, because no test keys were available during development. These parts were tested:
> - mock-payment mode;
> - the signature-verification code paths;
> - the webhook handler, with locally HMAC-signed events: valid, tampered and duplicate deliveries;
> - refund bookkeeping, in mock mode.
>
> Run a full test-mode payment, failure, webhook and refund before going live.

## Tests

With the API running against the seeded database:

```bash
cd backend && npm test
```

There are 15 end-to-end tests. They cover:
- auth and role checks;
- QR validation;
- server-side pricing and tamper rejection;
- the online and cash order lifecycles with Socket.IO events;
- idempotency;
- webhook signature and duplicate handling;
- refunds;
- failed payments and retries;
- session isolation;
- service requests;
- dashboards, reports, exports and QR PDFs.

These tests create real orders in the database.

## Deployment

**Database:** any managed MySQL 8 database (PlanetScale-compatible, AWS RDS, DigitalOcean, Railway, etc.). Run `npx prisma migrate deploy` against it, then optionally `npm run db:seed` once.

**API** (Render, Railway, a VPS with PM2, …):
- Run `npm ci && npx prisma generate`, then `npm start`.
- Set `NODE_ENV=production`, `COOKIE_SECURE=true`, strong JWT secrets, `CORS_ORIGINS` and `FRONTEND_URL` set to the site URL, and the Razorpay and Cloudinary variables.
- Mock payments are disabled automatically in production.
- Use Cloudinary, because most hosts have ephemeral disks.
- Socket.IO needs sticky sessions if you run more than one instance.

**Frontend** (Vercel or any Node host):
- Set `NEXT_PUBLIC_API_URL` to the public API URL, then `npm run build && npm start`.
- If the API is served from a different domain, add that host to `images.remotePatterns` in `frontend/next.config.mjs`.
- Refresh cookies are `SameSite=None; Secure` only when `COOKIE_SECURE=true`. Serving the API and the site from the same parent domain (for example `api.example.com` and `example.com`) is the simplest setup.

After deploying, regenerate or print the table QR codes from **Admin → Tables**, so that they point at the production `FRONTEND_URL`.

## Security summary

- Bcrypt password hashes.
- Short-lived access JWT held in memory; rotating refresh token in an httpOnly cookie, with reuse detection.
- Every route enforces RBAC and branch scoping on the server.
- Prices, discounts, taxes and payment status are computed or verified only on the server.
- HMAC-verified payments and webhooks.
- Idempotency keys on order creation.
- Helmet, CORS allow-list, rate limits on the API, auth and customer endpoints, and Zod validation on every input.
- Audit log of admin and manager actions, viewable at **Admin → Audit logs**.
