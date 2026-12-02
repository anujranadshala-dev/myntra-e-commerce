# Myntra Clone: Full-stack E-commerce + AI Shopping Assistant

A production-style fashion e-commerce platform built on the MERN stack with TypeScript end to end.

> 🚧 Work in progress. See the [roadmap](#roadmap).

## Tech stack

| Layer    | Tech                                                                                                                        |
| -------- | --------------------------------------------------------------------------------------------------------------------------- |
| Frontend | React 19, TypeScript, Vite, Redux Toolkit, React Router 7, Tailwind CSS 4                                                   |
| Backend  | Node 22, Express 5, TypeScript, Mongoose 9, Zod 4, Pino                                                                     |
| Database | MongoDB: replica set (transactions), aggregation analytics, Atlas Search (native fallback); Vector Search for the assistant |
| API docs | OpenAPI 3.1 generated from Zod schemas, served with Swagger UI                                                              |
| Quality  | ESLint, Prettier, Vitest, Supertest, in-memory MongoDB for integration tests, GitHub Actions CI                             |
| Ops      | Multi-stage Docker image (non-root, healthcheck), docker-compose, graceful shutdown                                         |

## Repository layout

```
frontend/   React SPA                      → see frontend/README.md
backend/    REST API (/api/v1)             → see backend/README.md
docker-compose.yml                          MongoDB replica set + API
.github/workflows/ci.yml                    lint · typecheck · test · build (both apps) + Docker build
```

## Quick start

```bash
# 1. Database (pick one)
cd backend && npm install && npm run db:dev     # zero-install local MongoDB (keep it running), or:
docker compose up mongo                          # or use a free MongoDB Atlas cluster

# 2. API  → http://localhost:5000/api/docs
cd backend && cp .env.example .env               # then set JWT_ACCESS_SECRET
npm run seed && npm run dev

# 3. Web  → http://localhost:3000  (proxies /api to the backend)
cd frontend && npm install && npm run dev
```

## Roadmap

- [x] **Phase 0**: Frontend cleanup: routing, slice-based state, bug fixes, lint and tests
- [x] **Phase 1**: Backend foundation: Express 5 + TS, config validation, logging, error envelope, security middleware, OpenAPI, health probes, Docker, CI
- [x] **Phase 2**: Auth (JWT + rotating refresh cookie with reuse detection, RBAC) + products API with compound/partial/text indexes (a listing query went from examining 20,000 documents to 24)
- [x] **Phase 3**: Server-side cart/wishlist/addresses, checkout with stock reserved in MongoDB transactions (race-tested), Razorpay + webhooks with HMAC verification, idempotency keys, order state machine, auto-expiry of unpaid orders
- [x] **Phase 4**: Atlas Search (fuzzy, boosted, autocomplete, facets) with automatic native fallback; store and seller analytics with `$facet` aggregations (IST day buckets, partial and multikey indexes); trending products; code-split admin charts
- [x] **Phase 5**: AI shopping assistant (Gemini): tool calling over the real store APIs, hybrid vector + keyword retrieval (RRF), SSE streaming, human-in-the-loop add-to-cart, guardrails, offline tests + live evals
- [ ] **Phase 6**: E2E tests, deployment, performance write-up (`explain()` before/after indexes)
