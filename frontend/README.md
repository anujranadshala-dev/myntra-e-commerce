# Myntra Clone: Frontend

React 19 + TypeScript + Vite + Redux Toolkit + React Router 7 + Tailwind CSS 4.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server on http://localhost:3000 (`/api` is proxied to `:5000`) |
| `npm run build` | Type-check, then build for production |
| `npm run typecheck` | `tsc --noEmit` (strict mode) |
| `npm run lint` | ESLint (TypeScript + React Hooks rules) |
| `npm test` | Vitest unit tests for slices and selectors |
| `npm run format` | Prettier |

## Structure

```
src/
  components/   UI by feature (product, cart, checkout, orders, wishlist, admin, ui/Modal)
  constants/    catalogue + pricing rules (categories, sort options, coupons)
  hooks/        useShopActions (cart/wishlist + auth gate), useAuthGate
  layouts/      RootLayout (navbar, footer, global overlays)
  pages/        HomePage, NotFoundPage
  routes/       router + RequireAuth guard
  api/          RTK Query API slices (auth, products) + silent token refresh
  services/     mock order builder (replaced by the orders API in Phase 3)
  store/        Redux slices + memoized selectors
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
- Cart, wishlist and orders are still client-side until Phase 3.

Demo accounts (after `npm run seed` in `backend/`): `john@example.com / password123` · `seller@example.com / seller1234` · `john@admin.com / admin1234`
