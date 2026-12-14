# Supermarket Management Information System (MIS)

A web-based supermarket management system for managing day-to-day store operations from one place. It provides tools for point of sale, inventory control, purchasing, supplier management, staff access, reporting, and multi-store operations.

## Overview

The system uses a React and TypeScript frontend connected to a Node.js/Express REST API. The backend stores application data in PostgreSQL and uses Prisma ORM for database access.

### Main modules

- **Dashboard** — view sales performance, transaction activity, payment breakdowns, top-selling products, and inventory alerts.
- **Point of Sale (POS)** — record sales, calculate totals, apply discounts and tax, and support cash, mobile money, and card payments.
- **Products and categories** — manage product details, SKU and barcode information, prices, costs, categories, and product status.
- **Inventory** — monitor stock levels, low-stock and out-of-stock items, expiry dates, and stock movement history. Record stock adjustments and other inventory movements.
- **Purchases** — create purchase orders, track their status, and receive items into inventory, including partial deliveries.
- **Suppliers** — maintain supplier contact and business information.
- **Employees and access control** — manage user accounts and assign roles. Available roles are Administrator, Manager, Cashier, and Inventory Staff.
- **Reports and analytics** — review sales, product performance, purchases, inventory, and profit-and-loss information over selected date ranges.
- **Store settings** — configure store information, currency, tax, receipt notes, and expiry alert settings.
- **Multi-store workspaces** — create and switch between stores. Store data and permissions are scoped to the active store.

## Technology stack

| Area | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, TanStack Router, TanStack Query |
| UI | Tailwind CSS, Radix UI, Recharts, Lucide |
| Backend | Node.js, Express 5, TypeScript |
| Database | PostgreSQL |
| ORM and validation | Prisma 6, Zod |
| Authentication | JSON Web Tokens (JWT), bcrypt |
| API documentation | Swagger UI / OpenAPI |

## Project structure

```text
.
├── backend/
│   ├── prisma/
│   │   ├── migrations/
│   │   └── schema.prisma
│   └── src/
│       ├── config/
│       ├── docs/
│       ├── middleware/
│       ├── routes/
│       ├── services/
│       ├── app.ts
│       └── server.ts
├── src/
│   ├── features/
│   │   └── mis/
│   ├── services/
│   ├── components/
│   └── ...
├── package.json
└── README.md
```

The frontend lives in the repository root. The API and database configuration live in `backend/`.

## Getting started

### Requirements

- Node.js 20 or later
- npm
- PostgreSQL
- Git

### 1. Clone the repository

```bash
git clone https://github.com/louangeliza/screenshot-perfect.git
cd screenshot-perfect
```

### 2. Configure the database

Create a PostgreSQL database for the application. For example, using `psql`:

```sql
CREATE DATABASE supermarket_mis;
```

### 3. Configure the backend

Create `backend/.env`:

```env
NODE_ENV=development
PORT=4000
API_PREFIX=/api/v1
FRONTEND_URL=http://localhost:8080
DATABASE_URL="postgresql://YOUR_USER:YOUR_PASSWORD@localhost:5432/supermarket_mis?schema=public"
JWT_SECRET="replace-this-with-a-random-secret-at-least-32-characters-long"
JWT_EXPIRES_IN=8h
```

Replace the database username and password with your local PostgreSQL credentials. Use a strong, private JWT secret. Do not commit real environment files or secrets.

Install backend dependencies and generate the Prisma client:

```bash
cd backend
npm install
npx prisma generate
```

Apply the database migrations:

```bash
npx prisma migrate deploy
```

For a brand-new local development database where you are creating a new migration, use the Prisma development workflow instead:

```bash
npx prisma migrate dev
```

Do not use database reset commands on a database containing data you need to keep.

### 4. Configure the frontend

From the repository root, create `.env.local`:

```env
VITE_API_URL=http://localhost:4000/api/v1
```

Install frontend dependencies:

```bash
cd ..
npm install
```

### 5. Run the application

Start the backend in one terminal:

```bash
cd backend
npm run dev
```

Start the frontend in another terminal, from the repository root:

```bash
npm run dev
```

Open the local URL printed by Vite in your terminal.

## API

The backend API is versioned under:

```text
/api/v1
```

Main route groups:

| Route | Purpose |
| --- | --- |
| `/health` | API health check |
| `/auth` | Login, current user, and employee management |
| `/stores` | Store workspaces and memberships |
| `/dashboard` | Dashboard metrics and summaries |
| `/products` | Product management |
| `/categories` | Product categories |
| `/inventory` | Stock levels and stock movements |
| `/sales` | POS transactions and sales records |
| `/purchases` | Purchase orders and receiving |
| `/suppliers` | Supplier records |
| `/reports` | Operational and financial reports |
| `/settings` | Store configuration |

In development, interactive API documentation is available at:

```text
http://localhost:4000/api-docs
```

Authenticated requests use a Bearer token. Requests for a specific workspace include the active store in the `X-Store-Id` header; the backend checks the user's membership and role for that store.

## Available scripts

### Frontend (repository root)

| Command | Description |
| --- | --- |
| `npm run dev` | Start the frontend development server |
| `npm run build` | Build the frontend for production |
| `npm run preview` | Preview the production build |
| `npm run lint` | Run ESLint |
| `npm run test` | Run the test suite |

### Backend (`backend/`)

| Command | Description |
| --- | --- |
| `npm run dev` | Start the API in watch mode |
| `npm run build` | Compile the backend |
| `npm run start` | Start the compiled API |
| `npm run typecheck` | Run TypeScript checks |
| `npm run db:generate` | Generate the Prisma client |
| `npm run db:migrate` | Run Prisma's development migration workflow |
| `npm run db:studio` | Open Prisma Studio |

## Security notes

- Keep `.env` and `.env.local` files out of version control.
- Use a strong JWT secret and rotate exposed credentials.
- Use HTTPS and production-grade environment configuration when deploying.
- Employee permissions are role-based, and access to store data is checked against store membership.
- Interactive Swagger documentation is enabled only outside production by default.

## Project status

This repository contains the frontend and backend for the Supermarket MIS. The application is under active development; individual modules and workflows may continue to evolve.

## Frontend demo mode

The repository includes a browser-only demo so visitors can explore the interface without a running API or PostgreSQL database.

Start the demo locally:

```bash
npm install
npm run dev:demo
```

Build the static demo bundle:

```bash
npm run build:demo
```

Demo mode uses realistic sample records and an in-memory data adapter. Product changes, sales, refunds, inventory movements, purchase orders, supplier records, employee records, reports, and settings are simulated in the browser. Changes are shared between modules during the current page session, but are not written to localStorage, sessionStorage, or a server. Reloading the page starts a fresh demo with the original sample data.

The normal `npm run dev` workflow remains connected to the real backend. Do not set `VITE_DEMO_MODE=true` in a production backend deployment; use the dedicated demo command or demo build instead.
