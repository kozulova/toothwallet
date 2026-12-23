# Toothwallet

> Your dental history. Your expenses. Your control.

Toothwallet is a personal dental history and expense tracking application. It keeps visits, treatments, costs and documents in one place, and lets personal AI agents work with them through a local MCP server.

This is a learning project, not a production-ready medical records platform.

| Status                     |                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Implemented and tested** | Visits, expenses, clinics, teeth, files, overview, settings, export as PDF or JSON, MCP server, backup and restore |
| **Requires configuration** | Connecting an AI application, see [MCP server](#mcp-server).                                                       |
| **Not tested**             | Any real AI application, Safari, Firefox, the lint workflow on GitHub                                              |
| **Not implemented**        | Login, hosting, installation as an app (PWA)                                                                       |

More: [quality report](docs/QUALITY_REPORT.md), [roadmap](docs/ROADMAP.md), [deployment](docs/DEPLOYMENT.md).

## Requirements

- **Node.js 26** (current LTS). Version 24.15 or newer also works.
- **pnpm 12**
- **Docker** with Docker Compose, for MongoDB

## Setup

```bash
# 1. Node.js. With nvm, this uses the version in .nvmrc:
nvm install && nvm use

# 2. pnpm. Node.js 26 no longer includes Corepack, so install it with npm:
npm install --global pnpm@12

# 3. Dependencies
pnpm install

# 4. MongoDB. Start Docker Desktop first:
docker compose up -d

# 5. API and web app. Waits for MongoDB and creates the indexes:
pnpm dev
```

| Address                                              | What                           |
| ---------------------------------------------------- | ------------------------------ |
| http://localhost:5173                                | Web app                        |
| http://127.0.0.1:3000/api/v1/health                  | API health                     |
| http://127.0.0.1:3000/api/docs                       | API documentation (Swagger UI) |
| mongodb://127.0.0.1:27017/toothwallet?replicaSet=rs0 | MongoDB                        |

Optionally, add invented sample data to an empty database:

```bash
pnpm db:seed
```

`pnpm db:seed --reset` **deletes all records** first. The uploaded files stay on disk until you run `pnpm files:clean --delete`.

Check that everything is connected:

```bash
curl http://127.0.0.1:3000/api/v1/health
# {"status":"ok","version":"0.1.0","database":"up"}
```

Try the API in Swagger UI, or with curl:

```bash
curl http://127.0.0.1:3000/api/v1/dashboard
curl "http://127.0.0.1:3000/api/v1/visits?toothNumber=16"
```

Stop the apps with Ctrl+C and the database with `pnpm db:down`. Your data stays in a Docker volume.

### Configuration

No variable is required: the defaults work. To change something, copy the example file and edit it:

```bash
cp .env.example .env
```

| Variable                           | Default                                                | Meaning                                                   |
| ---------------------------------- | ------------------------------------------------------ | --------------------------------------------------------- |
| `MONGODB_URI`                      | `mongodb://127.0.0.1:27017/toothwallet?replicaSet=rs0` | The database                                              |
| `LOCAL_OWNER_ID`                   | `000000000000000000000001`                             | Owner of every record. Changing it hides existing records |
| `LOG_LEVEL`                        | `info`                                                 | How much is logged                                        |
| `API_HOST`, `API_PORT`             | `127.0.0.1`, `3000`                                    | Address of the API. Only this computer is allowed         |
| `ATTACHMENTS_DIR`                  | `data/attachments`                                     | Folder for uploaded files                                 |
| `ALLOWED_HOSTS`, `ALLOWED_ORIGINS` | The local addresses                                    | Who may call the API                                      |
| `MCP_CONFIRMATION`                 | `toothwallet`                                          | Who asks before an AI agent's record is saved             |

Variables are validated at startup. If one is invalid, the process stops and names it.

### Database

`docker-compose.yml` runs one MongoDB server as the replica set `rs0`, which transactions need. It sets itself up on the first start.

| To                                        | Run                                                                                |
| ----------------------------------------- | ---------------------------------------------------------------------------------- |
| Stop it and keep the data                 | `pnpm db:down`                                                                     |
| Replace all records with sample data      | `pnpm db:seed --reset`                                                             |
| Delete the whole database and start empty | `docker compose down --volumes`, then `docker compose up -d` and `pnpm db:indexes` |
| Look inside                               | `docker compose exec mongodb mongosh toothwallet`                                  |

The second and third **delete your records**. Make a backup first. Uploaded files stay on disk until you run `pnpm files:clean --delete`.

### Backup and restore

```bash
pnpm backup                       # into data/backups
pnpm backup /Volumes/MyDisk       # into another folder, for example an external disk
```

Each backup is a new folder with all records and uploaded files, such as `toothwallet-2026-12-23-181500`. MongoDB must be running. **A backup is not encrypted**, and one on the same disk does not help if the disk fails.

```bash
pnpm restore data/backups/toothwallet-2026-12-23-181500
```

This works with an empty database. If there are records already, it stops. With `--replace` it saves them to `data/backups` and then **replaces all of them**. If the backup is incomplete, nothing changes. Restore with the same version of Toothwallet that made the backup.

### Uploaded files

Files are kept in `data/attachments`, a private folder that only your user account can read and that Git ignores. File names there are random; the real names are in MongoDB. The files are not encrypted.

If an upload is interrupted, a file without a record can remain. `pnpm files:clean` counts such files and `pnpm files:clean --delete` deletes them. Check first that `.env` points to the right database, because files of another database count as unused.

## MCP server

The MCP server lets an AI agent on this computer read Toothwallet and prepare new records. It has 14 tools, described in [MCP_SPEC.md](docs/MCP_SPEC.md). Agents cannot change or delete saved records, and cannot open files.

> **Privacy:** the server is local, but the application that uses it usually sends what it reads, including treatments, notes and costs, to an AI provider. Connect it only if you accept that.

### Try it without an AI

MCP Inspector is a web page for calling the tools by hand. MongoDB must be running (`pnpm db:up`).

```bash
pnpm mcp:inspect
```

1. Open the address it prints, switch the server on and open **Tools**.
2. Run **Get dental profile**.
3. Run **Prepare an expense** with amount `250.00`, currency `USD`, category `root_canal` and payment date `2026-12-22`. Nothing is saved yet. Copy the `draftId` from the result.
4. Run **Save a prepared expense** with that `draftId`. Toothwallet's question appears. Choose "Save it" and submit.
5. The expense is now in the web app, marked "Added by AI agent". Run step 4 again: nothing is saved twice.

This uses your real records. Delete the test expense in the web app afterwards.

### Connect an AI application

Run `pnpm build` first, and keep MongoDB running. The application starts the MCP server itself. In the examples, replace both paths with your own absolute ones; `which node` prints the first.

**Claude desktop app** (chat). In the Claude menu of the menu bar choose Settings, then Developer, then Edit Config, and add `toothwallet` to `mcpServers`:

```json
{
  "mcpServers": {
    "toothwallet": {
      "command": "/absolute/path/to/node",
      "args": ["/absolute/path/to/toothwallet/apps/mcp/dist/main.js"],
      "env": { "MCP_CONFIRMATION": "agent" }
    }
  }
}
```

Quit Claude completely and open it again. The `env` line is explained under [Confirming](#confirming).

**Claude Code** (terminal):

```bash
claude mcp add --scope user --transport stdio toothwallet -- /absolute/path/to/node /absolute/path/to/toothwallet/apps/mcp/dist/main.js
```

Check it with `/mcp` inside Claude Code.

**Other applications** that support local (STDIO) servers usually take the same JSON. Where it goes depends on the application.

Then ask, by voice or by typing:

- "What does Toothwallet know about my teeth?"
- "I had a tooth extraction today on tooth 26. I paid 250 dollars."
- "I paid around 300, maybe 350 dollars." The agent should ask for the exact amount.

The server tells the agent how to behave. If your agent ignores that, paste the text from [TOOTHWALLET_AGENT_INSTRUCTIONS.md](docs/TOOTHWALLET_AGENT_INSTRUCTIONS.md) into its project or first message. More conversations to try are in [VOICE_AGENT_FLOW.md](docs/VOICE_AGENT_FLOW.md#3-example-conversations).

> **Tested so far:** MCP Inspector and the client of the official SDK. The steps for Claude follow the documentation of December 2026 and have not been tried with Toothwallet yet.

### Confirming

Before a record from an agent is saved, Toothwallet asks you itself. Your application shows the question (MCP calls this "elicitation"), so the agent cannot answer it for you.

| Application                 | Shows Toothwallet's question to you                                                                                                                                               |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MCP Inspector               | Yes, tested                                                                                                                                                                       |
| Claude Code in the terminal | Yes, according to its documentation                                                                                                                                               |
| Claude desktop app          | Not for local servers, according to open user reports ([1](https://github.com/anthropics/claude-code/issues/114333), [2](https://github.com/anthropics/claude-code/issues/96043)) |

If an application cannot show the question, the agent can read and prepare, but saving is refused. To allow it, set `MCP_CONFIRMATION` to `agent`, either for one application as in the example above, or for all in `.env`. Toothwallet then trusts the agent to ask you and cannot check that it did.

With `agent`, your application's own approval is the only safeguard outside the agent. When it asks whether it may use `confirm_dental_entry` or `confirm_expense_entry`, approve **once** and never choose "always allow".

## Commands

| Command                                        | Purpose                                          |
| ---------------------------------------------- | ------------------------------------------------ |
| `pnpm dev`                                     | API and web app, reloading on changes            |
| `pnpm build`                                   | Build everything                                 |
| `pnpm lint` / `pnpm lint:fix`                  | Check, or fix, code style and package boundaries |
| `pnpm typecheck`                               | Type check, including tests                      |
| `pnpm test`                                    | All tests                                        |
| `pnpm check`                                   | Lint, type check, test and build                 |
| `pnpm db:up` / `pnpm db:down` / `pnpm db:logs` | Start, stop or follow MongoDB                    |
| `pnpm db:indexes`                              | Create or update database indexes                |
| `pnpm db:seed`                                 | Add sample data to an empty database             |
| `pnpm backup [folder]`                         | Save all records and files                       |
| `pnpm restore <folder>`                        | Bring a backup back                              |
| `pnpm files:clean`                             | Find uploaded files without a record             |
| `pnpm api:start`                               | Run the built API                                |
| `pnpm mcp:start` / `pnpm mcp:inspect`          | Run or inspect the MCP server                    |
| `pnpm clean`                                   | Remove compiled server files                     |

Tests do not need Docker. They start their own temporary MongoDB, and the first run downloads it, which can take a few minutes.

## Structure

```text
apps/
  web/          React and Vite
  api/          NestJS REST API
  mcp/          MCP server for AI agents, over STDIO
packages/
  domain/       Rules without input or output
  shared/       Zod schemas and types shared by all apps
  application/  Application services, used by both the API and the MCP server
  database/     MongoDB connection, schemas and repositories
  config/       Environment validation
docs/           Product, architecture, API, MCP and design documentation
```

Business logic lives in `packages`, never in `apps`. Lint rules enforce which package may import which. Start with [ARCHITECTURE.md](docs/ARCHITECTURE.md), and read [CLAUDE.md](CLAUDE.md) before changing code.

## Security

There is no login. The API and database listen on this computer only, and the API rejects requests from other websites. Do not deploy Toothwallet to a public server in its current form. [DEPLOYMENT.md](docs/DEPLOYMENT.md) lists what must be built first.

## Troubleshooting

| Problem                                         | Solution                                                                                                                                                    |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Toothwallet can't reach its database"          | Run `pnpm db:up`. The API reconnects by itself within a few seconds                                                                                         |
| `pnpm db:up` cannot connect to Docker           | Start Docker Desktop                                                                                                                                        |
| "MongoDB is not reachable"                      | Run `pnpm db:up`                                                                                                                                            |
| An agent says it cannot save                    | Read [Confirming](#confirming)                                                                                                                              |
| An agent uses the wrong date                    | Tell it the date, or ask it to check with `get_status`                                                                                                      |
| `docker compose up -d` cannot connect to Docker | Start Docker Desktop and wait until it says it is running                                                                                                   |
| `pnpm dev` says "Waiting for MongoDB"           | Run `docker compose up -d` in another terminal. If it stays, look at `docker compose ps` and `pnpm db:logs`                                                 |
| MongoDB is "unhealthy", or "not primary"        | Wait 30 seconds after the first start. If it stays, make a backup if you can, then recreate the database as described under [Database](#database)           |
| "not a complete Toothwallet backup"             | Name the folder that contains `backup.json`, not the one above it                                                                                           |
| `ERR_PNPM_OUTDATED_LOCKFILE` on GitHub          | Run `pnpm install` and commit `pnpm-lock.yaml`                                                                                                              |
| Port 27017 is in use                            | Another MongoDB is running. Stop it, then run `pnpm db:up` again                                                                                            |
| Port 3000 is in use (`EADDRINUSE`)              | Stop the other program. To use another port, change `API_PORT`, `ALLOWED_HOSTS` and `ALLOWED_ORIGINS` in `.env`, and the proxy in `apps/web/vite.config.ts` |
| Port 5173 is in use                             | Stop the other program. The port is fixed because the API only accepts known addresses                                                                      |
| `Unsupported engine`                            | Run `nvm use`                                                                                                                                               |
