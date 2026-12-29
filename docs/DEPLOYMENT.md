# Toothwallet: Running and Deployment

> **Toothwallet is not deployed anywhere, and must not be put on the internet yet.** Records need a sign-in, but anyone with a Google account may sign in, there is no HTTPS, and nothing is encrypted. This document prepares for a later deployment and says what is missing.

## 1. Status

| | Part |
|---|---|
| **Implemented and tested** | Local setup with Docker Compose; replica set; sample data; backup and restore |
| **Implemented, not yet confirmed on GitHub** | The lint and test workflows |
| **Evaluated only** | Vercel, Render, Railway, MongoDB Atlas, Cloudflare R2 (section 4) |
| **Not implemented** | File storage in R2, a hosted configuration, any deployment (section 5) |

Local testing replaced the official `mongo:8.3` image with one made from the same MongoDB version, because the test computer could not download images. The official image is used for the first time on your computer.

## 2. Running it locally

The steps are in the [README](../README.md#setup). What happens:

| Step | Result |
|---|---|
| `docker compose up -d` | MongoDB on `127.0.0.1:27017`. The health check in `docker-compose.yml` creates the replica set `rs0` on the first start. Transactions need it, even with one server |
| `pnpm dev` | Compiles, then starts the API, the web app and a short task `db` that waits for MongoDB and creates the indexes. The order of the two commands does not matter |
| `pnpm mcp:start` | Only when you want it. Normally the AI application starts the MCP server itself |

`pnpm db:up` does the same as `docker compose up -d`, and also waits and creates the indexes.

## 3. CI

`.github/workflows/lint.yml` runs `pnpm lint` for every push to `main` and every pull request: ESLint, the rules for package boundaries, and formatting. `.github/workflows/test.yml` runs `pnpm test` on the same occasions. The tests start their own temporary MongoDB, whose program is downloaded once and then cached. Neither workflow needs secrets.

It does **not** run the tests, the full type check or the builds. Run `pnpm check` on your computer before you push.

There is no deployment step. Before adding one, run `pnpm check` in the workflow as well, and let the platform wait for it: Render has "After CI Checks Pass" ([docs](https://render.com/docs/deploys)), Railway "Wait for CI" ([docs](https://docs.railway.com/deployments/github-autodeploys)) and Vercel "Deployment Checks" ([docs](https://vercel.com/docs/deployment-checks)).

## 4. Hosting options

Prices were read on the platforms' own pages on **23 December 2026**, in US dollars, without tax. They change often; check them again before deciding.

| Part | Option | Price | Limits that matter here |
|---|---|---|---|
| Frontend | [Vercel Hobby](https://vercel.com/pricing) | $0 | 100 GB and 1 million requests a month, then it pauses |
| Backend | [Render, free](https://render.com/docs/free) | $0 | Sleeps after 15 minutes; waking takes about a minute. Files on its disk are lost |
| Backend | [Render, smallest paid](https://render.com/pricing) | $7 a month | 512 MB memory, always on |
| Backend | [Railway Hobby](https://railway.com/pricing) | $5 a month, including $5 of use | Pay for use. About $4 a month for 370 MB of memory, plus processor time |
| Database | [Atlas Free](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) | $0 | 0.5 GB. **No regular backups.** Pauses after 30 days without a connection |
| Database | [Atlas Flex](https://www.mongodb.com/pricing) | Up to $30 a month | 5 GB |
| Files | [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/) | $0 up to 10 GB, then $0.0185 per GB | Downloads are free |

The API used about 370 MB after 40 PDF exports in a row, so 512 MB is enough for one person, but not generous.

### Recommendation

**Now: keep it on your own computer. $0.** It is the only option that is safe in the current state.

**To use it from your phone** without publishing it, consider a private network such as [Tailscale Serve](https://tailscale.com/kb/1312/serve). Only your own devices reach the address. It would need that address in `ALLOWED_HOSTS` and `ALLOWED_ORIGINS`, and a server for the built web app. **This was not tested.**

**Later, once section 5 is done: about $7 a month.**

| Part | Choice | Why |
|---|---|---|
| Frontend | Vercel Hobby | Free, and fast enough. It forwards `/api` to the backend, so the browser sees one address, and cookies and the Origin check keep working |
| Backend | Render, $7 | A fixed price, and it can wait for passing checks. Railway is equally suitable if you prefer paying for use |
| Database | Atlas Free, with `pnpm backup` on a schedule | Far more space than one person needs. The missing backups are the weak point. Choose Flex if that is not acceptable |
| Files | Cloudflare R2, private bucket | The files must not live on the backend's disk. Access stays through the API; never make the bucket public |

For a **public demo with invented data only**, the free Render instance is enough, but it still needs a way to stop strangers from storing things in it.

Not recommended: Kubernetes, Redis, Kafka or microservices. One API process and one database serve this application for years.

## 5. What must be built before a deployment

In this order. The API refuses to start on a public address (`API_HOST`) until the first is done, and that is intentional.

| # | Work | Where |
|---|---|---|
| 1 | A list of who may sign in. Login and sessions exist ([AUTHENTICATION.md](AUTHENTICATION.md)), but any Google account is accepted | `apps/api` |
| 2 | Limits for all requests. Login attempts are limited already | `apps/api` |
| 3 | A class for R2 that implements `FileStorage`, chosen by a variable | `apps/api/src/storage`, `services.module.ts` |
| 4 | `API_HOST` may be a public address, but only after the first step; trust in the platform's proxy | `packages/config`, `apps/api` |
| 5 | A rewrite of `/api` on Vercel. Check first that files of 20 MB pass through it | `apps/web` |
| 6 | The headers of the web pages, above all the content security policy. They are in `apps/web/vite.config.ts` and shown by `curl -I http://localhost:5173` while `vite preview` runs. The host has to send the same ones | `apps/web` |
| 7 | A plan for health data: region of the servers, deletion, who can read backups. In many countries, health data of other people is specially protected by law. Get legal advice before anyone else uses it | |

### Settings for that deployment

These are the existing variables. More will be added with R2.

| Variable | Hosted value | Secret |
|---|---|---|
| `MONGODB_URI` | The `mongodb+srv://` address from Atlas, with the database name `toothwallet`. In Atlas, allow only the addresses of the backend | **Yes** |
| `API_PORT` | The port the platform expects | |
| `ALLOWED_HOSTS`, `ALLOWED_ORIGINS` | The public address only | |
| `LOG_LEVEL` | `info` | |
| `ATTACHMENTS_DIR` | Not used once R2 is in place | |

Keep secrets in the settings of the platform, never in Git. `pnpm backup` locally and `pnpm restore` with the new `MONGODB_URI` would move the records. Tested between two local databases, not with Atlas.

### MCP

**The MCP server stays on your computer, also after a deployment.** It has no sign-in and speaks only to the application that started it, so there is no address to publish. A remote MCP server needs OAuth and is a separate project.
