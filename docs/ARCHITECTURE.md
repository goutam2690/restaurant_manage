# DineFlow – Architecture & Implementation Plan

## 1. Application architecture

```
┌────────────────────────────┐        REST (JSON, /api/*)        ┌──────────────────────────────┐
│ frontend/  (Next.js 15+,   │ ───────────────────────────────▶  │ backend/  (Node + Express,   │
│ App Router, JS only)       │ ◀───────────────────────────────  │ MVC, JS ES modules)          │
│                            │        Socket.IO (wss)            │                              │
│  (customer)  /menu …       │ ◀═══════════════════════════════▶ │  routes → controllers →      │
│  /admin/*    admin panel   │                                   │  services → Prisma           │
│  /manager/*  manager panel │                                   │  sockets/ (rooms per branch, │
│  /kitchen    KDS           │                                   │  per table-session)          │
└────────────────────────────┘                                   └──────────────┬───────────────┘
                                                                                │ Prisma ORM
                                         Razorpay API + webhooks ───────────▶   ▼
                                         Cloudinary (optional) ─────────▶  MySQL / MariaDB
```

* **Frontend** – Next.js App Router, Tailwind CSS v4, shadcn/ui (JSX), Lucide, Zustand, React Hook Form + Zod, Recharts, socket.io-client, Razorpay Checkout.js.
* **Backend** – Express REST API, Socket.IO server, Prisma (MySQL provider), JWT + rotating refresh tokens, bcrypt hashing, Zod validation, helmet, CORS, rate limiting, PDFKit, ExcelJS, qrcode, Razorpay SDK, Cloudinary (falls back to local `/uploads`).
* **Database** – MySQL 8 / MariaDB 10.4+ via Prisma.

## 2. ER diagram (core relations)

```
Role 1─* User *─1 Branch *─1 Restaurant 1─1 RestaurantSetting
                     │            │ 1─* Category 1─* MenuItem 1─* CustomizationGroup 1─* CustomizationOption
                     │            │                    │ 1─* MenuAddon
                     │            │ 1─* Coupon, 1─* Discount
                     │ 1─* RestaurantTable 1─* TableToken
                     │            │ 1─* TableSession 1─* ServiceRequest
                     │            │
                     └─ 1─* Order *─1 RestaurantTable, *─1 TableSession, *─1 Restaurant
                              │ 1─* OrderItem 1─* OrderItemAddon      (name/price snapshots)
                              │            1─1 KitchenTask
                              │ 1─1 Payment 1─* PaymentTransaction   (webhook event ids unique)
User 1─* RefreshToken, 1─* AuditLog, 1─* Notification
```

Full schema: `backend/prisma/schema.prisma` (24 required models + `RefreshToken`).

## 3. Folder structure

```
restaurant-menu-with-payment/
├─ backend/
│  ├─ prisma/ schema.prisma, seed.js
│  ├─ src/
│  │  ├─ config/        env, prisma, razorpay, cloudinary
│  │  ├─ controllers/   one per module
│  │  ├─ middleware/    auth, roles, validate, error, upload, rateLimit
│  │  ├─ routes/        one router per module, mounted in routes/index.js
│  │  ├─ services/      pricing, order workflow, payment, qr, reports, notifications, audit
│  │  ├─ sockets/       io bootstrap + emit helpers
│  │  ├─ utils/         ApiError, asyncHandler, tokens, money
│  │  ├─ validators/    zod schemas
│  │  ├─ app.js, server.js
│  └─ uploads/
├─ frontend/
│  ├─ app/ (customer)/ admin/ manager/ kitchen/ forgot-password/ reset-password/
│  ├─ components/ common/ customer/ admin/ manager/ kitchen/ ui/
│  ├─ hooks/ lib/ services/ store/ utils/
└─ docs/
```

## 4. Authentication flow

**Staff (admin / manager / kitchen)**
1. `POST /api/auth/login` → bcrypt compare → returns a short-lived **access JWT** (15 min, kept in memory) and sets a **refresh token** in an `httpOnly`, `SameSite=Lax` cookie (7 days, hashed in DB).
2. Each request sends `Authorization: Bearer <access>`. On 401 the client calls `POST /api/auth/refresh`, which **rotates** the refresh token (old one revoked; reuse of a revoked token revokes the whole family).
3. `authenticate` middleware verifies JWT and loads the user (must be active). `authorize(...roles)` checks role, and `branchScope` forces managers/kitchen staff to their assigned branch for every query.
4. Forgot password → single-use hashed reset token (30 min), emailed via SMTP or logged to the console in development.

**Customer (guest)**
1. QR → `/menu?table=<token>` (48-char random, non-guessable).
2. `POST /api/table-sessions` validates the token, table, branch and restaurant (all active) → creates a `TableSession` and returns a **customer session JWT** (`type: customer`, sessionId, tableId, branchId).
3. Every customer call (orders, payments, services, sockets) is tied to that session server-side; table identity is never taken from the request body.

## 5. Order lifecycle

```
PAYMENT_PENDING ──(payment verified)──▶ PLACED ──▶ ACCEPTED ──▶ PREPARING ──▶ READY ──▶ SERVED ──▶ COMPLETED
       │                                  │           │             │
       └────────────── CANCELLED ◀────────┴───────────┴─────────────┘   (reject / cancel with reason)
```
* Online orders start in `PAYMENT_PENDING` and are invisible to managers until payment is verified.
* Cash-at-counter orders start in `PLACED` with `paymentStatus = PENDING`; a manager records cash collection explicitly. `COMPLETED` requires `paymentStatus = PAID`.
* Accepting an order creates one `KitchenTask` per item (NEW → PREPARING → READY). When every task is READY the manager is notified (`kitchen_all_ready`) and marks the order READY.
* Transitions are validated by a single state machine (`services/orderWorkflow.js`).

## 6. Payment flow (Razorpay)

1. Customer places the order → backend recalculates every price from the DB → `Order(PAYMENT_PENDING)` (idempotency key prevents duplicates).
2. `POST /api/payments/create-order` → creates/reuses a Razorpay order for the server-side total.
3. Razorpay Checkout (UPI / cards / net banking / wallets) → `POST /api/payments/verify` with `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature` → HMAC-SHA256 verified with the key secret.
4. `POST /api/payments/webhook` (raw body, `X-Razorpay-Signature` verified with the webhook secret, `X-Razorpay-Event-Id` stored uniquely → duplicate webhooks are ignored) handles `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`.
5. `markOrderPaid` is an idempotent conditional update inside a transaction; only it can set `PAID`.
6. Refunds: admin → `POST /api/payments/:id/refund` → Razorpay refund API → transaction record.

## 7. API structure

| Module | Endpoints |
|---|---|
| Auth | `POST login, logout, refresh, forgot-password, reset-password`, `GET me` |
| Restaurants / branches | `GET/POST /restaurants`, `GET/PUT /restaurants/:id`, `PUT /restaurants/:id/settings`, `GET/POST /branches`, `PUT/DELETE /branches/:id` |
| Tables | `GET/POST /tables`, `PUT/DELETE /tables/:id`, `PATCH /tables/:id/status`, `POST /tables/:id/generate-qr`, `PATCH /tables/:id/qr-status`, `GET /tables/:id/qr`, `GET /tables/qr/pdf` |
| Table sessions (public) | `POST /table-sessions`, `GET /table-sessions/current` |
| Menu | `GET /menu` (public), `GET/POST/PUT/DELETE /categories`, `GET /menu/items`, `POST/PUT/DELETE /menu/items/:id` |
| Orders | `POST /orders/quote`, `POST /orders`, `GET /orders`, `GET /orders/:id`, `PUT /orders/:id/status`, `POST /orders/:id/cancel`, `POST /orders/:id/collect-cash`, `GET /orders/table/:tableId`, `GET /orders/my` |
| Kitchen | `GET /kitchen/tasks`, `PUT /kitchen/tasks/:id/status` |
| Payments | `POST create-order, verify, webhook`, `GET /payments`, `GET /payments/:id`, `POST /payments/:id/refund` |
| Service requests | `POST /service-requests`, `GET /service-requests`, `PUT /service-requests/:id/status` |
| Users | `GET/POST /users`, `PUT /users/:id`, `PATCH /users/:id/status`, `POST /users/:id/reset-password` |
| Dashboards / reports | `GET /admin/dashboard`, `GET /manager/dashboard`, `GET /admin/reports?type&format=json|xlsx|pdf` |
| Misc | `POST /uploads/image`, `GET/POST/PUT/DELETE /coupons`, `/discounts`, `GET /notifications`, `GET /audit-logs` |

## 8. Socket.IO architecture

* Connection auth: `socket.handshake.auth.token` = staff access JWT **or** customer session JWT. Invalid → connection refused.
* Rooms: `admins`, `branch:<id>:staff` (managers + admins), `branch:<id>:kitchen` (kitchen + managers), `session:<tableSessionId>` (customer).
* Customers only ever join their own session room; order payloads to them contain only their order.

| Audience | Events |
|---|---|
| Manager | `new_order`, `order_updated`, `payment_confirmed`, `service_request_created`, `service_request_updated`, `kitchen_status_updated`, `kitchen_all_ready` |
| Kitchen | `kitchen_new_order`, `kitchen_order_updated`, `kitchen_item_ready` |
| Customer | `order_status` plus `order_accepted`, `order_preparing`, `order_ready`, `order_served`, `order_completed`, `order_cancelled`, `payment_confirmed`, `service_request_updated` |
