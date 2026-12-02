# Myntra Clone: Frontend

React 19 + TypeScript + Vite + Redux Toolkit + React Router 7 + Tailwind CSS 4.

## Scripts

| Command             | What it does                                                                 |
| ------------------- | ---------------------------------------------------------------------------- |
| `npm run dev`       | Start the dev server on http://localhost:3000 (`/api` is proxied to `:5000`) |
| `npm run build`     | Type-check, then build for production                                        |
| `npm run typecheck` | `tsc --noEmit` (strict mode)                                                 |
| `npm run lint`      | ESLint (TypeScript + React Hooks rules)                                      |
| `npm test`          | Vitest unit tests for slices and selectors                                   |
| `npm run format`    | Prettier                                                                     |

## Structure

```
src/
  components/   UI by feature (product, cart, checkout, orders, wishlist, admin, ui/Modal)
  api/          RTK Query: auth, products, shop (cart/wishlist/addresses/orders/payments) + silent token refresh
  constants/    categories, sort options, order status labels/transitions
  hooks/        useShopActions/useCart/useWishlist, usePaymentFlow, useSessionRestore, useProductListing
  layouts/      RootLayout (navbar, footer, global overlays)
  pages/        HomePage, NotFoundPage
  routes/       router + RequireAuth guard
  store/        client-only state: auth session, filters, UI (all server data lives in the RTK Query cache)
  utils/        formatting helpers
```

## Routes

`/` catalogue · `/product/:id` · `/wishlist` · `/orders` · `/checkout` · `/admin` (sellers only)

Overlays are **routed modals**: the catalogue stays mounted underneath, and every view has a shareable URL
that works with the back button.

## Data & auth

- Server state comes from the API through **RTK Query** (`src/api/`): caching, request de-duplication, and cache invalidation after admin edits.
- The access token is kept **in memory only** (never in localStorage). On a 401, `baseQueryWithReauth` refreshes once through the httpOnly cookie, shared by all concurrent requests, then retries.
- On page load, `useSessionRestore` resumes the session from the cookie, and route guards wait for it.
- Cart, wishlist, addresses and orders all live on the server (`src/api/shopApi.ts`). Cart mutations write the returned cart straight into the cache. Wishlist toggles are optimistic with rollback. The client never computes prices.
- Checkout sends an `Idempotency-Key` per attempt. Online payment goes through `usePaymentFlow`, which opens Razorpay Checkout or a built-in test gateway when the API has no Razorpay keys.
- The admin route (dashboard + `recharts`) is **lazy-loaded**, so shoppers never download the charting code. Charts follow one rule set: one validated hue per chart, 2px lines, rounded thin bars, hover tooltips, and a table view for the time series.
- The AI assistant ("Ask Myra") streams answers over SSE (`src/api/assistantClient.ts`: fetch + incremental parser, refreshes once on 401). The panel is lazy-loaded (~5 kB gzipped). Product cards and add-to-cart proposals render from structured events, and model text is rendered as escaped text (no HTML).
- On logout or session expiry the whole API cache is wiped (store listener), so the next user on the same browser never sees the previous user's data.

Demo accounts (after `npm run seed` in `backend/`): `john@example.com / password123` · `seller@example.com / seller1234` · `john@admin.com / admin1234`

## End-to-end tests (Playwright)

```bash
npx playwright install chromium   # once
npm run e2e                       # or: npm run e2e:ui
```

`playwright.config.ts` starts an **isolated stack**: its own MongoDB replica set (port 27555), a freshly seeded
API (5055) and Vite (3055). Runs never touch your dev data and need no API keys: the mock payment gateway is
used and the assistant is disabled. 15 flows cover browsing, search, deep links, COD and online checkout,
a declined payment, the seller dashboard, the route guard, mobile layout, and **axe accessibility audits**
(WCAG 2.1 A/AA, failing on serious or critical findings).

On failure, the HTML report includes traces, screenshots and videos (`npx playwright show-report`). CI uploads them as an artifact.

### Accessibility fixes the audits drove

- Text colours raised to ≥ 4.5:1 contrast. The brand pink `#ff3f6c` (3.40:1) became `#d81b55` (4.99:1 on white, 4.54:1 on rose-50). The secondary grey, orange accent, gray-400, emerald-600 and rose-600 text moved to their nearest passing shades.
- Icon-only carousel arrows got accessible names. The logo link's accessible name now matches its visible text.
