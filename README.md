# ResaleMarket — Angular frontend

Angular 22 (standalone components, signals, lazy routes, zoneless) with Tailwind CSS 4 and Vitest. Part of the monorepo described in the [root README](../README.md);
architecture notes are in [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) and the coding rules in [CLAUDE.md](CLAUDE.md).

Requires Node.js 24.15+ (or 22.22.3+). From this folder:

```bash
npm ci                    # install exact dependency versions
npm start                 # dev server on http://localhost:4200 (proxies /api to http://localhost:8080)
npm test -- --no-watch    # unit tests (Vitest + jsdom)
npm run build             # production build into dist/
```

- `proxy.conf.json` forwards `/api`, `/swagger-ui` and `/v3/api-docs` to the backend, so the browser talks to a single origin.
- `src/environments/` holds the environment files; the API base URL is the relative `/api/v1` in every environment (a reverse proxy serves SPA and API from one origin in production).
- `src/styles.css` contains the Tailwind theme (brand colours, radii, shadows) and the reusable component classes.

## Container image

`Dockerfile` builds the app and serves it with nginx (an unprivileged image, port 8080); `nginx/default.conf.template` is the server: it serves the single-page app, forwards `/api/` to the API (`API_UPSTREAM`, default `http://api:8080`), sets the security headers and the caching rules (hashed files for a year, the page itself never). TLS is terminated in front of it. How the whole system is deployed, with the database and the API, is in [docs/DEPLOYMENT.md](../docs/DEPLOYMENT.md).

```bash
docker build -t resalemarket-web .
docker run --rm -p 8081:8080 -e API_UPSTREAM=http://host.docker.internal:8080 resalemarket-web     # http://localhost:8081
```

## End-to-end test

`e2e/` has a browser test of the whole journey of a seller (register, sign in, post an ad with a photo, see it, mark it as sold). It drives a running stack, so start the database, the API and the web app first (see the root README), then:

```bash
npm run e2e                      # uses the Chrome installed on the machine
E2E_BASE_URL=http://localhost:4200 npm run e2e
```
