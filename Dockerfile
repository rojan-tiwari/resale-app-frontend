# syntax=docker/dockerfile:1

# ---- build the web app --------------------------------------------------------------------------------------------------------
# Node 24 is what Angular 22 requires (see .nvmrc at the repository root). The dependency layer is cached until the lockfile changes.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build -- --configuration production

# ---- serve it -------------------------------------------------------------------------------------------------------------
# nginx-unprivileged runs as an ordinary user (uid 101) on port 8080, so the container needs no privileges at all. The server block is a
# template: at start-up the official entrypoint fills in ${API_UPSTREAM} (where /api/ is forwarded to) and nothing else.
FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime
ENV API_UPSTREAM=http://api:8080
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
