# HOME CORE

HOME CORE is a Rwanda-focused home goods marketplace built as a React client and Express REST API backed by SQLite. Amounts are stored as integer RWF. The current foundation includes a responsive storefront, product discovery, account registration and login, seller registration data, server-side role checks, seller product submissions, admin approval endpoints, cart operations, transactional checkout, inventory movements, payments recorded as pending, and customer/seller order listings.

## Architecture

- `client/`: React 18, React Router, Axios, Vite, and responsive CSS.
- `server/`: Express API, validation with Zod, JWT authentication, bcryptjs password hashing, security headers, rate limits, and parameterized SQLite queries.
- `server/src/database/schema.js`: idempotent SQLite schema setup. Foreign key enforcement and WAL are enabled at startup.
- `server/src/database/seed.js`: creates the ten standard categories. It can create the first admin account from environment variables.

## Run locally

Requires Node.js 20 or newer and npm.

```sh
npm install
cp server/.env.example server/.env
```

Set `JWT_SECRET` in `server/.env` to a unique random value of at least 32 characters. Then initialize the database and category list:

```sh
npm run db:seed -w server
npm run dev
```

The storefront is at <http://localhost:5173> and the API is at <http://localhost:4000>. SQLite defaults to `server/data/home-core.db`. Set `DATABASE_PATH` to change the database file location. Do not commit `.env`, database files, or uploads.

To create the first administrator, set `HOMECORE_ADMIN_EMAIL` and `HOMECORE_ADMIN_PASSWORD` (at least 12 characters) in the environment before `npm run db:seed -w server`. The insert is idempotent; use a unique email and keep the password secret. Never ship production secrets in the client.

## API outline

All endpoints are prefixed with `/api`; errors return `{ "error": "..." }`.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/health` | Public | Liveness |
| GET | `/categories` | Public | Category list |
| GET | `/products?q=&category=&sort=&min=&max=&page=` | Public | Search and filter active products |
| GET | `/products/:id` | Public | Product details, specifications, reviews |
| POST | `/auth/register` | Public | Register customer or seller (`name,email,password,role,businessName`) |
| POST | `/auth/login` | Public | Login; returns bearer token and user |
| GET | `/auth/me` | Signed in | Current token identity |
| GET/POST | `/cart` | Customer | Read cart / add `{productId,quantity}` |
| DELETE | `/cart/:productId` | Customer | Remove cart item |
| POST | `/checkout` | Customer | Create order with delivery address and payment method |
| GET | `/orders` | Signed in | Customer's orders or seller's authorized orders |
| POST | `/products` | Approved seller | Submit product for admin review |
| GET | `/admin/summary` | Admin | Database-backed marketplace counts |
| PATCH | `/admin/sellers/:id` | Admin | Approve/reject seller |
| PATCH | `/admin/products/:id` | Admin | Activate/reject/archive product |

Checkout re-reads prices and stock from SQLite, then creates the order, seller fulfillment rows, pending payment and delivery record, stock deductions, inventory movements, and cart clearing in one SQLite transaction. A pending payment is never represented as successful. Payment provider callbacks and verification are not connected.

## Current implementation boundaries

This is a staged foundation, not a claim that every item in the larger marketplace brief is complete. Customer sign-up/login, catalog, cart, COD order creation, baseline seller/admin APIs, and the public storefront are connected. Product images currently use image URLs; a secure upload flow is still needed. Admin management pages and category CRUD, seller-facing dashboards, customer profile/address book, wishlist persistence, reviews submission, payment verification/provider integration, delivery tracking, reports, comparison, recommendations, and API/integration test coverage remain to be implemented. No demo products or fabricated statistics are inserted. The product grid will be empty until real products are approved and added.

## Security notes

JWT secrets are server-only. Passwords are bcrypt hashed. SQL uses prepared statements. Zod validates write inputs, product prices/stock and checkout totals are taken from the database, seller/admin APIs enforce roles in Express, upload endpoints are not yet enabled, and sensitive admin approval writes create audit records. For a deployed environment, configure an explicit client origin, TLS, secret rotation, backups, and production monitoring before accepting real customer information.
# HomeCare
# HomeCare
# HomeCare
