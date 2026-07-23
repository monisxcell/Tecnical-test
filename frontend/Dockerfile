# ---------- Stage 1: build the Angular production bundle ----------
FROM node:20-alpine AS build

WORKDIR /app

# Install dependencies from the lockfile for reproducible builds.
COPY package*.json ./
RUN npm ci

# Build the app (production configuration).
COPY . .
RUN npm run build

# ---------- Stage 2: serve the SPA with nginx ----------
FROM nginx:1.27-alpine AS runtime

# SPA routing + /api reverse-proxy to the gateway.
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Angular's application builder emits into dist/<project>/browser.
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=5s --retries=5 \
  CMD wget -qO- http://localhost:80/ >/dev/null 2>&1 || exit 1

CMD ["nginx", "-g", "daemon off;"]
