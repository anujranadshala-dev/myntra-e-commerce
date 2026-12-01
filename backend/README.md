# Myntra Clone: API

Express 5 + TypeScript + MongoDB. Base URL: `/api/v1`. Interactive docs: **`/api/docs`** (raw spec: `/api/docs.json`).

## Running locally

```bash
npm install
cp .env.example .env
npm run db:dev     # terminal 1: local MongoDB replica set (first run downloads ~100 MB)
npm run seed       # demo users + 2,000 products (SEED_PRODUCTS=20000 for a bigger catalogue)
npm run dev        # terminal 2: API with hot reload on http://localhost:5000
```

Demo accounts (after `npm run seed`): `john@example.com / password123` (shopper) · `seller@example.com / seller1234` (seller) · `john@admin.com / admin1234` (admin)

| Script                               |                                                             |
| ------------------------------------ | ----------------------------------------------------------- |
| `npm run dev`                        | Watch mode (tsx)                                            |
| `npm run build` / `npm start`        | Compile to `dist/` / run compiled JS                        |
| `npm test`                           | Vitest + Supertest against an in-memory MongoDB replica set |
| `npm run lint` / `npm run typecheck` | ESLint / `tsc --noEmit`                                     |
| `npm run db:dev`                     | Local MongoDB without installing anything                   |
| `npm run seed`                       | Demo users + deterministic product catalogue                |
| `npm run db:explain`                 | Index proof: executionStats with vs without indexes         |

## Endpoints (v1)

| Method            | Path                   | Auth                   | Purpose                                                 |
| ----------------- | ---------------------- | ---------------------- | ------------------------------------------------------- |
| POST              | `/auth/register`       | –                      | Create account (role `user` or `seller`; never `admin`) |
| POST              | `/auth/login`          | –                      | Email + password → access token + refresh cookie        |
| POST              | `/auth/refresh`        | cookie                 | Rotate refresh token, new access token                  |
| POST              | `/auth/logout`         | cookie                 | Revoke session, clear cookie                            |
| GET               | `/auth/me`             | bearer                 | Current user                                            |
| GET               | `/products`            | –                      | Search · filter · sort · paginate · brand facets        |
| GET               | `/products/suggest?q=` | –                      | Search-as-you-type                                      |
| GET               | `/products/:idOrSlug`  | –                      | Product detail                                          |
| GET               | `/products/mine`       | seller/admin           | Seller dashboard list                                   |
| POST/PATCH/DELETE | `/products[/:id]`      | seller (owner) / admin | Manage products (delete is a soft delete)               |

## Authentication design

- **Access token:** a JWT (HS256, 15 min) sent as `Authorization: Bearer`. It's stateless, so no DB lookup per request. Verification pins the algorithm, issuer and audience, which blocks `alg: none` and token-confusion attacks.
- **Refresh token:** 48 random bytes in an **httpOnly, SameSite, path-scoped cookie** (`/api/v1/auth`). JavaScript can't read it, and it's only sent to auth endpoints. Only its **SHA-256 hash** is stored, so a leaked database can't be replayed.
- **Rotation with reuse detection:** every refresh atomically retires the old token and issues a new one in the same _family_. If a retired token is presented again (after a 10 s grace window for concurrent tabs), the whole family is revoked. That logs out both the attacker and the victim.
- **Automatic cleanup:** a TTL index on `expiresAt` makes MongoDB delete expired tokens itself.
- **Password handling:** bcrypt (cost 12). The 72-byte limit is enforced, not silently truncated. Login takes the same time and returns the same 401 for unknown emails and wrong passwords, which prevents account enumeration. Credential endpoints are rate-limited (10 per 15 min per IP).
- **Authorization:** `requireRole(...)` handles RBAC. Ownership checks live in the service layer: a seller can only modify their own products, an admin can modify any.

## Indexing strategy (products)

Each index exists for a specific query, with fields ordered by the **ESR rule (Equality → Sort → Range)**.

- Every listing index **ends with `_id`**. The API sorts by `_id` as a pagination tiebreaker, and without it in the index MongoDB falls back to an in-memory SORT. The tiebreaker's direction follows the primary sort, so an index can be walked backwards for descending sorts.
- Listing indexes are **partial** (`isActive: true`), so soft-deleted products never enter them.

| Index                                                              | Serves                                              |
| ------------------------------------------------------------------ | --------------------------------------------------- |
| `{ category, price, _id }`                                         | Category page sorted/filtered by price              |
| `{ category, ratingsCount, _id }`                                  | Category page by popularity (default)               |
| `{ brand, price, _id }`                                            | Brand filter + price sort                           |
| `{ createdAt, _id }` · `{ ratingsCount, _id }`                     | New arrivals · default listing                      |
| text `{ title:10, brand:8, subCategory:5, tags:3, description:1 }` | Weighted full-text search (Atlas Search in Phase 4) |
| `{ sellerId, createdAt }`                                          | Seller dashboard                                    |
| `{ slug }` unique                                                  | SEO-friendly product URLs                           |

`npm run db:explain` on a 20,000-product catalogue:

| Query                            | Docs examined (no index) | Docs examined (index) | Winning plan                             |
| -------------------------------- | ------------------------ | --------------------- | ---------------------------------------- |
| Men, under ₹2000, price low→high | 20,000 + in-memory SORT  | **24**                | `IXSCAN(category_price) → FETCH → LIMIT` |
| Footwear, most popular           | 20,000 + SORT            | **24**                | `IXSCAN(category_popularity)`            |
| Brand = Nike, price high→low     | 20,000 + SORT            | **24**                | `IXSCAN(brand_price)` (walked backwards) |
| New arrivals                     | 20,000 + SORT            | **24**                | `IXSCAN(newest)`                         |

Tests in `product.test.ts` assert these plans (no COLLSCAN, no SORT stage), so an index regression fails CI.

## Architecture

```
src/
  config/env.ts            Zod-validated environment (fail fast on bad config)
  lib/                     logger (pino), db (mongoose connection + ping)
  middleware/              validate (Zod), errorHandler + 404, rate limiting
  docs/openapi.ts          OpenAPI registry, generated from the Zod schemas
  modules/<feature>/       routes → controller → service → model, plus <feature>.schema.ts
  routes.ts                mounts modules under /api/v1
  app.ts                   createApp(): middleware pipeline (no listen, so it's testable)
  server.ts                bootstrap, graceful shutdown, process-level error handling
```

### Design decisions

- **One response envelope.** Success is `{ success: true, data, meta? }`. Error is `{ success: false, error: { code, message, details?, requestId } }`. Clients switch on `code`, a stable enum, and never on the message text.
- **Centralised error mapping.** Zod, Mongoose validation/cast errors, duplicate keys (11000), malformed JSON and oversized bodies all map to the right 4xx. Unknown errors return 500 with no internals leaked in production. Express 5 forwards async errors itself, so there's no `asyncHandler` wrapper.
- **Request IDs.** Every response has an `X-Request-Id` (an upstream ID is reused if it's safe). It appears in every log line and in error bodies, so a user-reported error can be traced straight to the logs.
- **Validation = documentation.** The Zod schemas validate and coerce requests _and_ generate the OpenAPI spec, so the docs can't drift.
- **Liveness vs readiness.** `/health` only checks that the process is up. `/health/ready` pings MongoDB and returns 503 if it's unreachable, so load balancers stop routing traffic without restarting the process.
- **Security baseline.** Helmet headers, CORS allow-list with credentials, 100 kb body limit, rate limiting, `strictQuery`, and log redaction of auth headers, cookies and passwords.
- **Graceful shutdown.** On SIGTERM the server stops accepting connections, drains in-flight requests, closes the DB pool, and force-exits after 10 s.
- **Replica set everywhere.** Dev (`db:dev`), Docker and tests all run a replica set, because checkout (Phase 3) uses multi-document transactions.
