# syntax=docker/dockerfile:1

# ---- deps: full install (cached unless the lockfile changes) ----
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# --ignore-scripts: skips mongodb-memory-server's binary download (dev/test only).
RUN npm ci --ignore-scripts

# ---- build: compile TypeScript ----
FROM deps AS build
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# ---- runtime: production deps + compiled JS only, non-root ----
FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/dist ./dist
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:${PORT:-5000}/api/v1/health || exit 1
# Run node directly (not via npm) so SIGTERM reaches the app and graceful shutdown runs.
CMD ["node", "dist/server.js"]
