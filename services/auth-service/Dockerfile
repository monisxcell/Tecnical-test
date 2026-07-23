# ============================================================
# Multi-stage build for auth-service (NestJS).
# Listens on internal port 3000 (see architecture doc section 6).
# ============================================================

# ---------- Stage 1: build ----------
FROM node:20-alpine AS build
WORKDIR /app

# Build toolchain required to compile the argon2 native addon.
RUN apk add --no-cache python3 make g++

COPY package*.json ./
RUN npm ci

COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN npm run build

# Drop dev dependencies to slim the runtime image (keeps compiled argon2).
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
