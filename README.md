# HOME CORE

HOME CORE is a Rwanda-focused home goods marketplace built as a React client and Express REST API backed by SQLite. Amounts are stored as integer RWF. The storefront supports search, sorting, product details, persistent wishlist, comparison, a rule-based budget assistant, newsletter signup, cart quantity changes, and checkout. Customers, sellers, and administrators have separate protected workspaces. Seller registration requires admin approval; product updates and uploaded images return to product moderation. Checkout creates seller-specific fulfillment records, delivery and pending payment records, reduces stock, and records inventory movements in one transaction. Customers can track/cancel eligible orders and review delivered purchases after moderation.

## Architecture

- `client/`: React 18, React Router, Axios, Vite, and responsive CSS.
- `server/`: Express API, validation with Zod, HTTP-only JWT cookies, bcryptjs password hashing, security headers, rate limits, image validation, and parameterized SQLite queries.
- `server/src/database/schema.js`: idempotent SQLite schema setup. Foreign key enforcement and WAL are enabled at startup.
- `server/src/database/demo-catalog.js`: idempotently adds ten clearly labeled demo preview products and their categories. The API initializes these on startup; demo items are visible but cannot be purchased.
- `server/src/database/seed.js`: initializes the demo catalog. It can create the first admin account from environment variables.

## Run locally

Requires Node.js 20 or newer and npm.

```sh
npm install
cp server/.env.example server/.env
```

Set `JWT_SECRET` in `server/.env` to a unique random value of at least 32 characters. Then initialize the database, categories, and demo preview catalog:

```sh
npm run db:seed -w server
npm run dev
```

The storefront is at <http://localhost:5173> and the API is at <http://localhost:4000>. SQLite defaults to `server/data/home-core.db`. Set `DATABASE_PATH` to change the database file location. Product image uploads are kept in `server/uploads`. Do not commit `.env`, database files, or uploads.

To create the first administrator, set `HOMECORE_ADMIN_EMAIL` and `HOMECORE_ADMIN_PASSWORD` (at least 12 characters) in `server/.env` before `npm run db:seed -w server`. The insert is idempotent; use a unique email and keep the password secret. Never ship production secrets in the client.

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
| GET | `/checkout/quote` | Customer | Database-backed subtotal, delivery fee, total, COD availability, and configured payment instructions |
| GET | `/orders` | Signed in | Customer's own orders include delivery status and tracking code; sellers see authorized orders |
| GET | `/orders/:id/items` | Owner / seller | Authorized order line items |
| PATCH | `/orders/:id/cancel` | Customer | Cancel eligible order and restock inventory |
| GET/POST/DELETE | `/wishlist[/:productId]` | Customer | Read and maintain wishlist |
| GET | `/addresses` | Customer | List saved delivery addresses |
| POST | `/products/:id/reviews` | Customer | Submit verified delivered-purchase review for moderation |
| GET | `/compare?ids=1,2` | Public | Compare up to four products |
| POST | `/assistant/recommendations` | Public | Budget and keyword-based product suggestions |
| POST | `/newsletter` | Public | Persist newsletter subscription |
| POST | `/contact` | Public | Submit a validated support request |
| POST | `/products` | Approved seller | Submit product for admin review |
| GET/PATCH | `/seller/products` | Seller | Read and update own product listings |
| POST | `/seller/products/:id/image` | Seller | Upload JPEG, PNG, or WebP image (5 MB maximum) |
| GET | `/dashboard/customer`, `/dashboard/seller` | Customer / seller | Database-backed dashboard summaries |
| GET | `/seller/orders`, `/seller/orders/:id/details` | Seller | Own fulfillment work and its delivery details |
| GET | `/seller/reviews`, `/seller/reports/sales` | Seller | Reviews and daily order value for own catalog |
| GET | `/admin/summary` | Admin | Database-backed marketplace counts |
| GET | `/admin/users`, `/admin/products`, `/admin/products/:id`, `/admin/orders`, `/admin/payments`, `/admin/reviews`, `/admin/audit-logs` | Admin | Marketplace management lists and product details |
| PATCH | `/admin/sellers/:id` | Admin | Approve/reject seller |
| PATCH | `/admin/products/:id` | Admin | Edit, approve/reject, or archive a product |
| POST | `/admin/products/:id/image` | Admin | Upload and validate a product image |
| PATCH | `/admin/orders/:id`, `/admin/reviews/:id` | Admin | Advance order / moderate review |
| PATCH | `/admin/payments/:id` | Admin | Manually record verified, failed, or refunded external payments with audit history |
| GET/POST/PUT/DELETE | `/admin/categories[/:id]` | Admin | Manage product categories |
| GET/PATCH | `/admin/settings` | Admin | Set delivery fee, Cash on Delivery availability, and customer-facing payment instructions |
| GET | `/admin/reports/sales`, `/admin/reports/inventory`, `/admin/recent-transactions` | Admin | Daily verified revenue, low stock, and recent payment records |
| GET/PATCH | `/admin/contact-messages[/:id]` | Admin | Review support requests and mark them open or resolved |

Checkout re-reads prices and stock from SQLite, then creates the order, seller fulfillment rows, pending payment and delivery record, stock deductions, inventory movements, and cart clearing in one SQLite transaction. A pending payment is never represented as successful. Checkout accepts a transaction reference for configured external payment channels. An administrator must verify the transfer against the provider or bank before marking it received; refund records are only allowed for cancelled orders. The development-only simulation cannot be verified and is rejected in production. No payment provider API or automatic callback is connected.

## Current implementation boundaries

Payment provider integration and automatic callbacks are not implemented because provider credentials are not available. Administrators configure public payment instructions and manually verify incoming transactions; no transfer is initiated by the site. The development-only simulation clearly states no charge was sent. Revenue totals include verified payments on non-cancelled orders. Admins configure a flat RWF delivery fee and Cash on Delivery availability; fee changes apply to new checkouts. Delivery records support manual tracking codes and seller-specific fulfillment; carrier integration remains a deployment-specific connection. Contact form submissions are stored in the administrator's support inbox; outbound email notifications are not configured. The rule-based assistant and comparison are live, but generated catalog content is intentionally absent. No demo products or fabricated dashboard statistics are inserted; the storefront is empty until sellers add products and admins approve them.

## Smoke checks

With the API running and an administrator seeded, run:

```sh
HOMECORE_ADMIN_EMAIL=admin@example.rw HOMECORE_ADMIN_PASSWORD='your-admin-password' npm run test:smoke -w server
```

The suite exercises authentication, seller and product approval, search, wishlist, cart, checkout, payment instruction and verification workflows, order fulfillment and tracking, review moderation, contact support, comparison, recommendations, and newsletter signup. It uses uniquely named test records and removes them afterward.

## Security notes

JWT secrets are server-only. Passwords are bcrypt hashed. SQL uses prepared statements. Zod validates write inputs, product prices/stock and checkout totals are taken from the database, seller/admin APIs enforce roles in Express, uploads accept JPEG, PNG, and WebP images up to 5 MB and validate file signatures, and sensitive admin approval writes create audit records. For a deployed environment, configure an explicit client origin, TLS, secret rotation, backups, and production monitoring before accepting real customer information.
# HomeCare
# HomeCare
# HomeCare
# HomeCare
