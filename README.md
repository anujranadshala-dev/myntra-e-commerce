# Myntra Clone: Full-stack E-commerce with an AI Shopping Assistant

[![Build](https://github.com/anujranadshala-dev/myntra-e-commerce/actions/workflows/build.yml/badge.svg)](https://github.com/anujranadshala-dev/myntra-e-commerce/actions/workflows/build.yml)
[![Test](https://github.com/anujranadshala-dev/myntra-e-commerce/actions/workflows/test.yml/badge.svg)](https://github.com/anujranadshala-dev/myntra-e-commerce/actions/workflows/test.yml)

A production-style fashion store built with the MERN stack and TypeScript end to end. It has server-owned
pricing, race-safe checkout with MongoDB transactions, Razorpay payments, Atlas Search, sales analytics,
and **Myra**, a Gemini-powered shopping assistant that searches the catalogue, tracks orders and fills
your bag through tool calling.

**Live demo:** [myntra-e-commerce-amber.vercel.app](https://myntra-e-commerce-amber.vercel.app/) · **API docs:** [myntra-api-hk37.onrender.com/api/docs](https://myntra-api-hk37.onrender.com/api/docs) · **API status:** [`/health/ready`](https://myntra-api-hk37.onrender.com/api/v1/health/ready)

> The API runs on Render's free plan, which sleeps when idle: the **first** visit after a quiet spell can take 30–60 seconds to load. After that it is fast.

### 🔑 Demo accounts

These come from the seed data (`npm run seed`) and work on the live demo and on a local setup.

| Role    | Email                | Password      | What you can try                                                                                     |
| ------- | -------------------- | ------------- | ---------------------------------------------------------------------------------------------------- |
| Shopper | `john@example.com`   | `password123` | Browse, search, wishlist, bag, checkout, order history, ask Myra                                     |
| Seller  | `seller@example.com` | `seller1234`  | Seller dashboard: own sales, own products (price, sizes, stock) and own orders                       |
| Admin   | `john@admin.com`     | on request    | Admin dashboard: store-wide analytics, every product, orders and refunds, users (make seller, block) |

The admin password is not published because admin can manage every customer's orders. Locally the seed sets it
to `admin1234`; on a remote database (Atlas) it generates a random one and prints it once.

### 💳 Trying checkout: test mode, no real money

Payments run on **Razorpay test mode**: the real Razorpay checkout, but every method (cards, netbanking,
wallets, UPI) is simulated and nobody is ever charged. Use one of Razorpay's **Indian** test cards:

| Card                | Number                | Expiry          | CVV          | OTP                          |
| ------------------- | --------------------- | --------------- | ------------ | ---------------------------- |
| Visa (debit)        | `4100 2800 0000 1007` | any future date | any 3 digits | any 4–10 digits, e.g. `1234` |
| Mastercard (credit) | `5555 5100 0008 1006` | any future date | any 3 digits | any 4–10 digits              |

- Want to see a **failed payment**? Use `4100 2800 0008 0001` and choose **Failure**. The order stays unpaid,
  the items stay reserved for 15 minutes, and you can retry.
- International test cards (e.g. `4111 1111 1111 1111`) are rejected with _"International cards are not
  supported"_. That's Razorpay's account setting, not a bug.
- **Cash on Delivery** always works.

More test cards: [Razorpay test card details](https://razorpay.com/docs/payments/payments/test-card-details/).

---

## Highlights

|                                     |                                                                                                                                                                                                                               |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🧠 **AI assistant (Gemini)**        | Tool calling over the real store APIs. Hybrid **vector + keyword retrieval** fused with Reciprocal Rank Fusion. Answers stream over **SSE**. Add-to-cart needs the shopper's confirmation. Guardrails, 26-case **live evals** |
| 🔒 **Checkout that can't oversell** | Stock reserved in a **multi-document transaction** with conditional decrements. A test fires two concurrent purchases of the last unit and asserts exactly one wins                                                           |
| 💳 **Payments**                     | Razorpay order → **HMAC-verified** payment → idempotent webhook. **Idempotency keys** stop duplicate orders. Unpaid orders expire and release stock                                                                           |
| ⚡ **Indexing that's measured**     | ESR-ordered compound, **partial**, multikey, TTL and text indexes. A category listing went from **20,000 documents examined → 24** (`npm run db:explain`), and tests assert the query plans                                   |
| 🔎 **Search**                       | Atlas Search (fuzzy, boosted, autocomplete, facets) with automatic fallback to native text search                                                                                                                             |
| 📊 **Analytics**                    | One `$facet` aggregation per dashboard: GMV, revenue, AOV, cancellation rate, IST day buckets, top products, low stock                                                                                                        |
| 🔐 **Auth**                         | Short-lived JWT plus a rotating httpOnly refresh cookie with **reuse detection**. **Continue with Google** (ID token verified server-side, account linking safe against pre-account hijacking). bcrypt, RBAC, rate limiting   |
| ✅ **Tested at every layer**        | 169 API tests (real in-memory MongoDB) · 16 frontend unit tests · **21 Playwright E2E** flows including **axe accessibility** audits · live LLM evals                                                                         |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    SPA["React 19 SPA<br/>RTK Query · React Router<br/>lazy admin + chat chunks"]
  end
  subgraph Vercel
    CDN["Static assets + CDN"]
  end
  subgraph Render["Render (Node 22)"]
    API["Express 5 API<br/>Zod validation · JWT/RBAC<br/>OpenAPI docs"]
    AG["Assistant agent loop<br/>tools · SSE"]
    JOB["Order-expiry job"]
  end
  subgraph Atlas["MongoDB Atlas"]
    DB[("Collections<br/>transactions")]
    SEARCH["Atlas Search<br/>+ Vector Search"]
  end
  GEM["Gemini<br/>chat + embeddings"]
  RZP["Razorpay"]

  SPA -->|"/api/* (same-origin rewrite)"| CDN --> API
  API --> DB
  API --> SEARCH
  AG --> GEM
  AG --> API
  API <-->|"orders · HMAC webhooks"| RZP
  JOB --> DB
```

## Tech stack

| Layer    | Tech                                                                                                 |
| -------- | ---------------------------------------------------------------------------------------------------- |
| Frontend | React 19, TypeScript, Vite, Redux Toolkit + RTK Query, React Router 7, Tailwind CSS 4, Recharts      |
| Backend  | Node 22, Express 5, TypeScript, Mongoose 9, Zod 4, Pino, @google/genai                               |
| Data     | MongoDB replica set (transactions), aggregation pipelines, Atlas Search, Atlas Vector Search         |
| Quality  | Vitest, Supertest, mongodb-memory-server, Playwright, axe-core, ESLint, Prettier, GitHub Actions     |
| Ops      | Docker (multi-stage, non-root), Render Blueprint, Vercel, health/readiness probes, graceful shutdown |

## Repository layout

```
frontend/                React SPA             → frontend/README.md
  e2e/                   Playwright specs (isolated stack: own DB, API and web server)
backend/                 REST API (/api/v1)    → backend/README.md (design decisions, indexes, payments, AI)
docs/DEPLOYMENT.md       Atlas + Render + Vercel, step by step
render.yaml              Render Blueprint for the API
.github/workflows/       build.yml (lint · typecheck · builds · Docker) · test.yml (API · unit · E2E) · assistant-evals.yml (on demand)
docker-compose.yml       MongoDB replica set + API
```

## Run it locally

```bash
# 1. Database: zero-install local MongoDB replica set (keep this terminal open)
cd backend && npm install && npm run db:dev

# 2. API → http://localhost:5000/api/docs
cp .env.example .env            # set JWT_ACCESS_SECRET; optionally GEMINI_API_KEY for the assistant
npm run seed                    # demo users, 2,000 products, 90 days of orders
npm run embed                   # optional: embeddings for the assistant's semantic search
npm run dev

# Payments: with no Razorpay keys, a built-in mock gateway is used. For the real checkout window, put
# rzp_test_* keys from https://dashboard.razorpay.com (Test mode → API Keys) into RAZORPAY_KEY_ID /
# RAZORPAY_KEY_SECRET in .env and restart. Leave RAZORPAY_WEBHOOK_SECRET empty locally (Razorpay can't reach localhost).

# 3. Web → http://localhost:3000
cd ../frontend && npm install && npm run dev
```

## Testing

| Layer                 | Command                                | What it proves                                                                                                                                                                   |
| --------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API integration (169) | `cd backend && npm test`               | Auth flows, RBAC, transactions under concurrency, payment signatures, webhook idempotency, query plans, analytics maths, the assistant loop with a scripted model                |
| Frontend unit (16)    | `cd frontend && npm test`              | Token-refresh de-duplication, SSE parsing across chunk boundaries, cache resets on logout                                                                                        |
| End-to-end (21)       | `cd frontend && npm run e2e`           | Real browser: browse, search, deep links, COD and online checkout, declined payment, seller and admin dashboards (refunds, blocking users), mobile layout, **WCAG 2.1 AA (axe)** |
| LLM evals (26)        | `cd backend && npm run eval:assistant` | Tool choice and arguments on real Gemini, refusals (off-topic, prompt extraction, PINs)                                                                                          |

## Deploy

**Live now:** web on Vercel ([myntra-e-commerce-amber.vercel.app](https://myntra-e-commerce-amber.vercel.app/)), API on Render, data on MongoDB Atlas. Render and Vercel redeploy automatically on every push to `main`.

To deploy your own copy, see **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**. It takes about 45 minutes on free tiers (Atlas M0, Render, Vercel).

## How it was built

| Phase | Scope                                                                                                                   |
| ----- | ----------------------------------------------------------------------------------------------------------------------- |
| 0     | Frontend cleanup: routing, slice-based state, bug fixes, lint and tests                                                 |
| 1     | Backend foundation: config validation, error envelope, logging, security middleware, OpenAPI, health probes, Docker, CI |
| 2     | Auth (JWT + rotating refresh with reuse detection, RBAC) and products API with measured indexes                         |
| 3     | Server-side cart, wishlist and addresses; transactional checkout; Razorpay + webhooks; idempotency; order state machine |
| 4     | Atlas Search with fallback; aggregation analytics; trending; code-split charts                                          |
| 5     | AI shopping assistant: tools, hybrid retrieval, streaming, guardrails, evals                                            |
| 6     | Playwright E2E + accessibility fixes, deployment config, CI E2E job, documentation                                      |
