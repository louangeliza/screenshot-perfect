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

Update `DATABASE_URL` in `.env` with your local PostgreSQL username, password, and database name.

Create the database if you have not already:

```sql
CREATE DATABASE supermarket_mis;
```

Generate Prisma Client and create the initial database migration:

```bash
npm run db:generate
npm run db:migrate -- --name init
```

Start the development server:

```bash
npm run dev
```

Check the API at:

- `http://localhost:4000/`
- `http://localhost:4000/api/v1/health`

The health endpoint checks both the API process and its PostgreSQL connection.

## Environment variables

See `.env.example`. Never commit your real `.env` file or database credentials.
