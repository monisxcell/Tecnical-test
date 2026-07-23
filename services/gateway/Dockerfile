# ============================================================
# Multi-stage build for the API gateway / BFF (NestJS).
# Listens on internal port 3000; published to the host as 8080
# in docker-compose (see architecture doc section 6).
# ============================================================

# ---------- Stage 1: build ----------
FROM node:20-alpine AS build
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN npm run build

# Drop dev dependencies to slim the runtime image.
RUN npm prune --omit=dev

# ---------- Stage 2: runtime ----------
FROM node:20-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./

# Run as the unprivileged built-in user.
USER node

EXPOSE 3000
CMD ["node", "dist/main.js"]
