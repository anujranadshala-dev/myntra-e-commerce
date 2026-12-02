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

| Script                               |                                                              |
| ------------------------------------ | ------------------------------------------------------------ |
| `npm run dev`                        | Watch mode (tsx)                                             |
| `npm run build` / `npm start`        | Compile to `dist/` / run compiled JS                         |
| `npm test`                           | Vitest + Supertest against an in-memory MongoDB replica set  |
| `npm run lint` / `npm run typecheck` | ESLint / `tsc --noEmit`                                      |
| `npm run db:dev`                     | Local MongoDB without installing anything                    |
| `npm run seed`                       | Demo users + deterministic product catalogue                 |
| `npm run db:explain`                 | Index proof: executionStats with vs without indexes          |
| `npm run search:sync`                | Create/update the Atlas Search + vector indexes (Atlas only) |
| `npm run embed`                      | Gemini embeddings for products (incremental, popular first)  |
| `npm run eval:assistant`             | Assistant evals against the real model (pass-rate gate)      |

`npm run seed` also creates 60 extra shoppers and ~700 orders over 90 days (weekend peaks, realistic order
lifecycles), so the analytics dashboards have data. Adjust with `SEED_PRODUCTS` / `SEED_ORDERS`.

## Endpoints (v1)

| Method              | Path                                           | Auth                       | Purpose                                                   |
| ------------------- | ---------------------------------------------- | -------------------------- | --------------------------------------------------------- |
| POST                | `/auth/register`                               | –                          | Create account (role `user` or `seller`; never `admin`)   |
| POST                | `/auth/login`                                  | –                          | Email + password → access token + refresh cookie          |
| POST                | `/auth/refresh`                                | cookie                     | Rotate refresh token, new access token                    |
| POST                | `/auth/logout`                                 | cookie                     | Revoke session, clear cookie                              |
| GET                 | `/auth/me`                                     | bearer                     | Current user                                              |
| GET                 | `/products`                                    | –                          | Search · filter · sort · paginate · brand facets          |
| GET                 | `/products/suggest?q=`                         | –                          | Search-as-you-type                                        |
| GET                 | `/products/:idOrSlug`                          | –                          | Product detail                                            |
| GET                 | `/products/mine`                               | seller/admin               | Seller dashboard list                                     |
| POST/PATCH/DELETE   | `/products[/:id]`                              | seller (owner) / admin     | Manage products (delete is a soft delete)                 |
| GET/DELETE          | `/cart`                                        | bearer                     | Cart with live prices + server-computed summary           |
| POST/PATCH/DELETE   | `/cart/items[/:itemId]`                        | bearer                     | Add (merges same size) · change qty · remove              |
| POST/DELETE         | `/cart/coupon`                                 | bearer                     | Apply / remove coupon (`GET /coupons` lists them)         |
| GET/PUT/DELETE      | `/wishlist[/:productId]`                       | bearer                     | Idempotent add/remove (`$addToSet` / `$pull`)             |
| GET/POST/PUT/DELETE | `/users/me/addresses[/:id]`                    | bearer                     | Saved addresses (exactly one default)                     |
| POST                | `/orders`                                      | bearer + `Idempotency-Key` | Checkout: COD or RAZORPAY                                 |
| GET                 | `/orders[/:id]`                                | bearer (owner/admin)       | Order history / detail (+ payment instructions if unpaid) |
| POST                | `/orders/:id/verify-payment`                   | bearer                     | Verify the gateway signature → PLACED + PAID              |
| POST                | `/orders/:id/cancel`                           | bearer (owner/admin)       | Cancel until shipped. Releases stock, flags refunds       |
| GET, PATCH          | `/admin/orders`, `/admin/orders/:id/status`    | admin                      | All orders · state-machine status updates                 |
| POST                | `/payments/razorpay/webhook`                   | HMAC signature             | `payment.captured` / `order.paid` / `payment.failed`      |
| POST                | `/payments/mock/pay`                           | bearer (dev only)          | Simulated gateway when no Razorpay keys are set           |
| GET                 | `/products/trending?days=&limit=`              | –                          | Best sellers by units in the last N days                  |
| GET                 | `/admin/analytics/overview?days=`              | admin                      | Store KPIs, daily GMV, status/payment mix, top products   |
| GET                 | `/seller/analytics/overview?days=`             | seller/admin               | The same, computed from the seller's own line items       |
| POST                | `/assistant/chat`                              | optional bearer            | AI assistant, streamed as Server-Sent Events              |
| GET                 | `/assistant/sessions/:id`, `/assistant/status` | owner / –                  | Conversation transcript · configuration status            |

## AI shopping assistant ("Myra", Gemini)

```
POST /assistant/chat ──▶ agent loop (max 4 rounds) ──▶ ChatModel interface ── GeminiChatModel | ScriptedModel (tests)
        ▲ SSE: session · text · tool · ui · done · error        │
        │                                                     tools (Zod-validated args)
        └──────── product cards / add-to-cart proposals ◀──── search_products → hybrid retrieval
                                                              get_product_details · get_trending_products
                                                              get_my_orders (session user only) · get_store_info
                                                              prepare_add_to_cart (proposal, shopper confirms)
```

**Why it's built this way**

- **Grounded, not generative, facts.** Every product, price, order and policy the assistant mentions comes from a tool result. The system prompt forbids inventing them, and the UI renders products from structured `ui` events rather than parsing model text.
- **Hybrid retrieval (RAG).** `search_products` fuses **vector search** (Gemini `gemini-embedding-2`, 768 dims, asymmetric `task: search result | query:` / `title: … | text:` prefixes) with **keyword search** (Atlas Search or the text index) using **Reciprocal Rank Fusion**. Vectors catch intent ("something for a beach wedding"), keywords catch exact brands. The vector backend is Atlas `$vectorSearch` with pre-filters when the `products_vector` index exists, otherwise an in-memory cosine scan. With no embeddings at all it degrades to keyword search.
- **Tools are the security boundary.** Arguments are validated with the same Zod schema that generates the JSON Schema the model sees. Identity (`userId`) comes from the JWT, never from model arguments. No tool mutates state: add-to-cart is a proposal the shopper confirms (human in the loop). Product descriptions are passed as data, and the prompt says to ignore instructions inside them (prompt-injection hygiene).
- **Bounded cost and latency.** At most 4 tool rounds per message, 24 messages of history (windowed so a tool result is never orphaned from its call), 500-character input limit, 20 messages per 5 minutes per IP, `maxOutputTokens`, and token usage logged per turn. Closing the tab aborts the upstream model call.
- **Streaming.** The response is SSE over POST. `Cache-Control: no-transform` keeps the compression middleware from buffering the stream (verified: events arrive as the model produces them).
- **Provider-agnostic.** `ChatModel` is a small interface. The Gemini adapter replays the model's raw parts verbatim, because Gemini 3 requires its _thought signatures_ back on function-call turns. Model IDs are configuration (`GEMINI_CHAT_MODEL`, `GEMINI_EMBEDDING_MODEL`), not code.
- **Tested two ways.** Unit/integration tests (no network) use a scripted model and a deterministic fake embedder to test the loop, the SSE protocol, session ownership, loop caps, failure handling and retrieval. `npm run eval:assistant` runs 16 real prompts against Gemini and checks tool choice, arguments and refusals (off-topic, prompt extraction, UPI PIN), failing below an 80% pass rate.

**Setup:** put `GEMINI_API_KEY` in `.env` (from https://aistudio.google.com/apikey), then `npm run embed` and restart the API. Without a key the endpoint returns 503 and the rest of the app is unaffected.

## Search: Atlas Search with automatic fallback

On startup the API runs `$listSearchIndexes`. If the `products_search` index exists and is queryable it
uses **Atlas Search**. Otherwise (a local mongod, or CI) it uses the native text index. `SEARCH_ENGINE`
can force either one.

|                | Atlas Search (`$search`)                                                                  | Native fallback                 |
| -------------- | ----------------------------------------------------------------------------------------- | ------------------------------- |
| Typos          | `fuzzy: { maxEdits: 1, prefixLength: 1 }`: "nkie" finds Nike                              | none                            |
| Relevance      | field boosts title 6 › brand 5 › subCategory 3 › tags 2 › description 1, English stemming | weighted `$text`                |
| Autocomplete   | edge-gram `autocomplete` fields (brand, subCategory, title)                               | case-insensitive prefix match   |
| Filters        | non-scoring `filter` clauses (`equals`, `in`, `range`) inside `$search`                   | regular query on B-tree indexes |
| Count + facets | `$searchMeta` (`count`, `facet` on the `brand` token field)                               | `countDocuments` + `$group`     |

- The index definition lives in code (`src/modules/search/atlasSearch.ts`) and is applied with `npm run search:sync`, like a migration.
- Plain browsing with no search text always uses the B-tree indexes (exact filters and sorts are faster there).
- CI can't run `$search`, so tests pin the generated pipelines and assert that **every queried path is mapped in the index definition**. An unmapped path fails silently on Atlas, returning no results instead of an error.

## Analytics (aggregation pipelines)

One `$facet` round trip computes every breakdown over the same matched orders: KPIs, GMV per day,
status mix, payment mix, top products and top brands. A second small pipeline computes the previous
period for "vs previous" deltas.

- **Definitions are explicit.** _GMV_ is the value of non-cancelled orders. _Revenue_ is money actually collected (`payment.status = PAID`; COD counts once delivered). Orders still awaiting online payment are excluded.
- **Time zone.** Days are bucketed with `$dateTrunc` in **Asia/Kolkata**, and missing days are filled with zero. A test places an order at 23:30 IST and asserts it stays on that day (UTC bucketing would move it).
- **Seller scope.** `$unwind` line items, then keep only `items.sellerId = me`, using the seller snapshot stored on each order line. Mixed-seller orders split correctly, and order counts are de-duplicated (`$group` by order first).
- **Indexes** (checked with `explain`: documents examined = documents returned):

| Query                                | Index                                                                                                                                    |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Store range `createdAt ∈ [from, to)` | `orders { createdAt: -1 }`                                                                                                               |
| Seller range                         | multikey `orders { 'items.sellerId': 1, createdAt: -1 }`                                                                                 |
| Low-stock alerts                     | **partial** `products { stock: 1 } WHERE isActive AND stock <= 10`. It reads 10 docs out of 20,000 and stays tiny as the catalogue grows |

## Checkout & payments design

**Money is computed only on the server.** The cart stores references (product, size, qty), never prices. Every cart response and every checkout re-prices from the products collection. The client sends `{ addressId, paymentMethod }` and nothing else that affects the amount.

**Stock can't be oversold.** Checkout runs in a **MongoDB multi-document transaction**:

1. Conditional decrement per product: `updateOne({ _id, stock: { $gte: qty } }, { $inc: { stock: -qty } })`. The check and the write are a single atomic operation, so there's no read-then-write race.
2. If any line fails, the error aborts the transaction and **every earlier decrement is rolled back** (all-or-nothing).
3. The order document is created in the same transaction (COD also empties the bag there).

Two shoppers buying the last unit at the same instant: one transaction hits a write conflict, `withTransaction` retries it, the retry sees `stock: 0`, and it gets `409 OUT_OF_STOCK`. A test fires the two requests concurrently and asserts exactly one order and stock `0`.

**Online payments (Razorpay):**

```
POST /orders (RAZORPAY) → create gateway order (outside the transaction: no side effects in retried code)
                        → transaction: reserve stock + order PENDING_PAYMENT (expires in 15 min)
browser: Razorpay Checkout → { order_id, payment_id, signature }
POST /orders/:id/verify-payment → HMAC-SHA256(order_id|payment_id, key_secret), constant-time compare
                        → transaction: PLACED + PAID + remove purchased lines from the bag
webhook payment.captured → same idempotent transition (covers "paid, then closed the tab")
```

- **Idempotency.** An `Idempotency-Key` header plus a unique partial index on `(userId, idempotencyKey)`. A retried or double-clicked checkout returns the original order (200), even when both requests arrive concurrently.
- **Idempotent payment confirmation.** The transition is guarded by `status: 'PENDING_PAYMENT'`, so the browser callback and the webhook can arrive in any order, any number of times.
- **Webhook signature.** Verified over the **raw request bytes** (`express.raw` is mounted before `express.json`). Re-serialised JSON would never match.
- **Expiry.** A background sweeper (every 60 s, guarded transactions, safe across multiple instances) cancels unpaid orders and releases their stock. A payment that arrives after expiry is never kept silently: the order is flagged `REFUND_PENDING`.
- **Order snapshots.** Line items and the shipping address are copied into the order, so later price, title or address edits don't rewrite history.
- **State machine.** `PLACED → PROCESSING → SHIPPED → OUT_FOR_DELIVERY → DELIVERED`. Customers can cancel until it ships. Cancel releases stock exactly once.
- **No keys? No problem.** Without `RAZORPAY_KEY_ID/SECRET`, a mock gateway with the _same_ HMAC scheme is used, so tests and local dev exercise the real verification code. Add `rzp_test_*` keys to switch to Razorpay test mode with no code changes.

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
