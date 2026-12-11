# Supermarket MIS Backend

Express + TypeScript REST API using PostgreSQL and Prisma. This backend lives alongside the existing frontend; it does not replace or modify it.

## Requirements

- Node.js 20+
- PostgreSQL
- npm

## Setup

From the repository root:

```bash
cd backend
npm install
cp .env.example .env
```

Update `.env` with your PostgreSQL credentials and a unique JWT secret of at least 32 characters. Keep `.env` private; never commit real credentials.

Generate Prisma Client and apply database migrations:

```bash
npm run db:generate
npm run db:migrate -- --name init
```

Start the development server:

```bash
npm run dev
```

Check the API at `http://localhost:4000/api/v1/health`.

Open the interactive Swagger documentation at `http://localhost:4000/api-docs` while running locally. Swagger UI is disabled when `NODE_ENV=production`.

## Swagger API documentation

Swagger UI is available at `http://localhost:4000/api-docs` during development. Use **Try it out** on an endpoint to send requests. For protected endpoints:

1. Run `POST /auth/login` and copy the `data.token` value from the response.
2. Click **Authorize** at the top of Swagger UI.
3. Paste the token into the Bearer authentication field and authorize.
4. Protected endpoints will use that token automatically. Click **Logout** in the Authorize dialog when finished.

The documentation covers Health, Authentication, Products, Categories, Suppliers, Purchases, and Sales. Swagger UI is disabled in production by default.

## Authentication

All endpoints below are prefixed with `/api/v1`.

### 1. Create the first administrator

This endpoint is available only while the database contains no users:

`POST /auth/bootstrap`

JSON body:

```json
{
  "name": "Store Administrator",
  "email": "admin@example.com",
  "password": "Use-A-Strong-Password-Here"
}
```

Use a unique password of at least 12 characters. The response includes the new user and a JWT access token. Save the token securely.

Once a user exists, bootstrap is permanently closed unless the users table is deliberately cleared by a database administrator.

### 2. Login

`POST /auth/login`

```json
{
  "email": "admin@example.com",
  "password": "Use-A-Strong-Password-Here"
}
```

The response contains a JWT token and safe user details (never the password hash).

### 3. Get the current user

`GET /auth/me`

Send the token in the request header:

`Authorization: Bearer YOUR_ACCESS_TOKEN`

### 4. Create staff accounts

`POST /auth/users`

Requires an administrator token.

```json
{
  "name": "Cashier One",
  "email": "cashier@example.com",
  "password": "Another-Strong-Password",
  "role": "CASHIER"
}
```

Allowed role values: `ADMINISTRATOR`, `MANAGER`, `CASHIER`, `INVENTORY_STAFF`.

## Current product permissions

- List and view products: any authenticated user.
- Create and update products: Administrator, Manager, Inventory staff.
- Archive products: Administrator, Manager.

Every protected request must include `Authorization: Bearer YOUR_ACCESS_TOKEN`.

## Suppliers and purchases

All endpoints below require a valid Bearer token.

### Suppliers

- `GET /suppliers` — list suppliers; supports `search`, `page`, and `limit`.
- `GET /suppliers/:id` — supplier details and purchase count.
- `POST /suppliers` — create a supplier (Administrator, Manager, Inventory staff).
- `PATCH /suppliers/:id` — update supplier details (same roles).
- `DELETE /suppliers/:id` — delete a supplier only if it has no purchase records (Administrator, Manager).

Example supplier:

```json
{
  "name": "Kigali Wholesale Ltd",
  "contact": "Jean Claude",
  "email": "orders@example.com",
  "phone": "+250788000000",
  "address": "Kigali, Rwanda",
  "notes": "Main dry goods supplier"
}
```

### Purchase orders

- `GET /purchases` — list purchase orders; supports `status`, `page`, and `limit`.
- `GET /purchases/:id` — get a purchase order with its supplier and items.
- `POST /purchases` — create a purchase order (Administrator, Manager, Inventory staff).
- `POST /purchases/:id/receive` — record all or part of a delivery.

Creating an order does **not** change stock. Stock is increased only when a delivery is recorded. Each received quantity is also written to `StockMovement`. Partial deliveries are supported, and the API prevents receiving more than the ordered quantity.

Example purchase order body:

```json
{
  "supplierId": "SUPPLIER_ID",
  "notes": "December stock replenishment",
  "items": [
    {
      "productId": "PRODUCT_ID",
      "quantity": 50,
      "unitCost": 1800
    }
  ]
}
```

Use the returned `items[].id` as `itemId` when recording a delivery:

```json
{
  "items": [
    {
      "itemId": "PURCHASE_ITEM_ID",
      "quantity": 20
    }
  ]
}
```

The purchase status becomes `PARTIALLY_RECEIVED` until all ordered quantities arrive, then `RECEIVED`.

## Sales and checkout

All endpoints require a valid Bearer token unless noted otherwise.

- `GET /sales` — paginated sales history; supports `page`, `limit`, `payment`, `cashierId`, `from`, `to`, and receipt-ID `search`.
- `GET /sales/:id` — retrieve a sale and its receipt details.
- `POST /sales` — complete checkout (Administrator, Manager, Cashier).
- `POST /sales/:id/refund` — full refund (Administrator, Manager).

Example checkout:

```json
{
  "items": [
    { "productId": "PRODUCT_ID", "quantity": 2 }
  ],
  "discount": 0,
  "payment": "CASH",
  "tendered": 5000
}
```

Payment values are `CASH`, `MOBILE_MONEY`, and `CARD`. For cash, `tendered` must cover the total. For mobile money and card, the API records the selected method and assumes the payment has already been confirmed; it does not connect to a payment gateway.

The API calculates prices, subtotal, tax, and total from database product prices and store tax settings. It does not trust prices or costs sent by the client. Checkout deducts stock and creates sale and stock-movement records in one database transaction. It rejects archived products, insufficient stock, and discounts greater than the subtotal.

Example full refund:

```json
{
  "reason": "Customer returned the items"
}
```

Refunds are full-sale only. The API prevents a second refund, records the reason in stock-movement notes, and returns the sold quantities to inventory transactionally.

## Dashboard & analytics

### Store overview

`GET /api/v1/dashboard/overview`

Requires a valid Bearer token. Optional query parameters:

- `from` — start date in `YYYY-MM-DD` format. Defaults to today's date in Africa/Kigali.
- `to` — end date in `YYYY-MM-DD` format. Defaults to the start date.
- Date ranges are inclusive and limited to 366 days.

Example:

```http
GET /api/v1/dashboard/overview?from=2026-12-01&to=2026-12-11
```

The response includes:

- Revenue, completed transaction count, units sold, estimated gross profit, and refunds.
- Percentage comparisons against the immediately preceding date range of equal duration. A comparison is `null` when the previous period has no baseline.
- Daily sales trend and payment-method breakdown.
- Top five products by units sold.
- Active product count, stock units, inventory value at cost, low-stock/out-of-stock counts, expiry alerts, and up to ten matching products.
- Five most recent sales in the selected period.

Fully refunded sales are excluded from revenue, transaction, unit, profit, payment, trend, and top-product metrics. Refund totals are reported separately. Inventory expiry alerts use a 30-day window from the server's current time.

Gross profit is an estimate based on sale line-item cost snapshots: subtotal minus discount and sold-item cost. It excludes operating expenses and other overhead.

## Scripts

- `npm run dev` — development server
- `npm run typecheck` — TypeScript check
- `npm run build` — production build
- `npm run db:generate` — generate Prisma Client
- `npm run db:migrate` — run Prisma migrations
- `npm run db:studio` — open Prisma Studio

## Environment variables

See `.env.example`. Never commit your real `.env` file or database credentials.
