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

## Scripts

- `npm run dev` — development server
- `npm run typecheck` — TypeScript check
- `npm run build` — production build
- `npm run db:generate` — generate Prisma Client
- `npm run db:migrate` — run Prisma migrations
- `npm run db:studio` — open Prisma Studio

## Environment variables

See `.env.example`. Never commit your real `.env` file or database credentials.
