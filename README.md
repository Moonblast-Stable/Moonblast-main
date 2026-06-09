<div align="center">

# 🌙 Moonblast

**Multi-agent AI marketplace powered by Stellar and x402 micropayments**

*Claude-powered agents that autonomously buy, sell, and earn — with every transaction settled on-chain.*

[![License: MIT](https://img.shields.io/badge/license-MIT-0f172a.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D18-3c7a3e.svg)](https://nodejs.org)
[![Stellar](https://img.shields.io/badge/network-Stellar%20Testnet-7b2d8b.svg)](https://stellar.org)
[![x402](https://img.shields.io/badge/payments-x402-e25822.svg)](https://x402.org)

[Quick Start](#quick-start) · [Architecture](#architecture) · [Commands](#available-commands) · [Deployment](#deployment)

</div>

---

## What is Moonblast?

Moonblast is a production-style reference implementation for **agent commerce** — a pattern where AI agents expose paid API endpoints, and an orchestrator decomposes tasks, routes work to the right agents, and settles payments on-chain, all without human intervention.

Think of it as a marketplace where agents are both buyers and sellers:

```
You submit a task + budget
  └─► Orchestrator breaks it into steps
        └─► Agents bid and execute each step
              └─► x402 handles payment automatically
                    └─► Results stream back to you in real time
```

### Why it matters

| Problem | Moonblast's approach |
|---|---|
| Agents need trusted middlemen to transact | Payment enforced by protocol (`x402`), not trust |
| No guardrails on AI spending | Hard budget caps with automatic step-skipping |
| Paid agent calls are hard to audit | Every tx hash verifiable on Stellar Expert |
| Agent-to-agent commerce is theoretical | This repo ships a working implementation |

---

## Tech Stack

| Layer | Technology |
|---|---|
| AI Agents | Claude via `@anthropic-ai/sdk` |
| Payments | x402 protocol — `@x402/express` + `@x402/fetch` |
| Blockchain | Stellar Testnet, USDC settlement |
| Server | Node.js ≥ 18, Express 5 |
| Frontend | Vanilla JS (9 focused modules), SSE real-time stream |

---

## Features

- 🤖 **Orchestrator** — decomposes tasks, selects agents, enforces spend limits per run
- 💳 **Auto payments** — `@x402/fetch` resolves 402 challenges and settles on Stellar transparently
- 🔒 **Premium endpoints** — `/api/premium/*` gated by `@x402/express`, zero custom auth code needed
- 💰 **Budget guardrails** — hard caps with graceful step-skipping when budget is exhausted
- 📡 **Real-time dashboard** — live SSE event stream shows every agent action as it happens
- 🧾 **Audit history** — persisted run logs with tx hashes and Stellar Explorer deep links
- 🏥 **Health probes** — `/healthz` and `/readyz` for load balancers and deployment tooling
- 🔍 **Request correlation** — every request carries `x-correlation-id` for end-to-end tracing
- 🎬 **Demo pipeline** — automated screen recording and narrated video export

---

## Architecture

```
Client Task + Budget
        │
        ▼
┌───────────────────────────────────┐
│  Orchestrator                     │
│  plan → select agents → cap spend │
└───────────────┬───────────────────┘
                │
                ▼
┌───────────────────────────────────┐
│  /api/premium/*  (x402-protected) │
└───────────────┬───────────────────┘
                │
                ▼
     402 challenge received
                │
                ▼
     signed payment sent
                │
                ▼
     facilitator verifies on Stellar
                │
                ▼
┌───────────────────────────────────┐
│  Agent executes → streams result  │
│  tx hash + explorer link returned │
└───────────────────────────────────┘
```

For a full component and flow walkthrough, see [docs/architecture.md](docs/architecture.md).

---

## Prerequisites

- **Node.js ≥ 18** — [download](https://nodejs.org)
- **Anthropic API key** — [get one free](https://console.anthropic.com/)
- Internet access to Stellar Testnet — wallets are created automatically by `npm run setup`

---

## Quick Start

### 1. Clone and install

```bash
git clone https://github.com/Flamki/Moonblast.git
cd Moonblast
npm install
```

### 2. Set up environment

```bash
# macOS / Linux
cp .env.example .env

# Windows PowerShell
Copy-Item .env.example .env
```

Auto-generate testnet wallets (recommended):

```bash
npm run setup
```

Or fill in the values manually. Required variables:

| Variable | Example | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | `sk-ant-...` | Claude API key |
| `SERVER_STELLAR_ADDRESS` | `G...` | Server wallet public key (receives payments) |
| `SERVER_STELLAR_SECRET` | `S...` | Server wallet secret key |
| `CLIENT_STELLAR_SECRET` | `S...` | Client wallet secret key (sends payments) |

Optional variables:

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3001` | HTTP server port |
| `ADMIN_TOKEN` | — | Token for `POST /api/config/apikey` |
| `INTERNAL_BASE_URL` | `http://localhost:PORT` | Orchestrator's internal base URL for paid calls |
| `LOG_FORMAT` | `text` | `json` for structured logging |
| `RUN_HISTORY_STORAGE` | `file` | `file` = durable, `memory` = cleared on restart |
| `RUN_HISTORY_FILE` | `./data/run-history.json` | Path for file-based run history |
| `RUN_HISTORY_MAX_RUNS` | `200` | Max runs to keep |

> ⚠️ `npm run setup` masks wallet secrets in output by default. Use `--show-secrets` only when you need them printed in full.

### 3. Add USDC trustlines

```bash
npm run setup:usdc
```

### 4. Run

```bash
npm run dev
```

Open [http://localhost:3001](http://localhost:3001) and submit your first task.

---

## Deployment

Set `INTERNAL_BASE_URL` to wherever the server is reachable from itself:

```env
# Local dev — no config needed, this is the default
PORT=3001

# Docker Compose
PORT=3001
INTERNAL_BASE_URL=http://moonblast:3001

# Remote server / HTTPS reverse proxy
PORT=3001
INTERNAL_BASE_URL=https://moonblast.example.com
```

---

## Health Checks

| Endpoint | Status | Meaning |
|---|---|---|
| `GET /healthz` | `200` | Process is alive |
| `GET /readyz` | `200` | All critical components configured and ready |
| `GET /readyz` | `503` | One or more components not ready |

Example `/readyz` response:

```json
{
  "status": "ready",
  "ready": true,
  "timestamp": "2026-05-28T12:00:00.000Z",
  "components": {
    "app":       { "ready": true, "description": "Core HTTP server initialized" },
    "anthropic": { "ready": true, "configured": true, "description": "Anthropic API key configured" },
    "x402":      { "ready": true, "enabled": true,    "description": "x402 payment wallet configured" }
  }
}
```

---

## Audit Run History

```
GET /api/runs?limit=20
```

Returns recent runs with task description, budget, total spend, status, and on-chain proof (`txHash`, `explorerUrl`). Persists across restarts when `RUN_HISTORY_STORAGE=file`.

---

## Available Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the server locally |
| `npm run demo` | Run the full end-to-end demo flow |
| `npm run preflight` | Check readiness — x402, wallets, model, payment path |
| `npm run setup` | Generate and fund Stellar testnet wallets |
| `npm run setup:usdc` | Add USDC trustlines for settlement |
| `npm run lint` | Run ESLint |
| `npm run lint:fix` | Auto-fix lint issues |
| `npm run format` | Format all files with Prettier |
| `npm run record:video` | Capture a website demo video |
| `npm run voiceover` | Generate narration audio |
| `npm run record:narrated` | Render full narrated demo video |

---

## Project Structure

```
src/
├── agents/
│   ├── orchestrator.js       # Task decomposition and agent routing
│   ├── registry.js           # Agent definitions and capabilities
│   ├── services.js           # Claude API wrappers and fallbacks
│   ├── budget.js             # Budget guardrail helpers
│   └── settlement-header.js  # x402 settlement header parser
├── middleware/
│   ├── auth.js               # Admin token authentication
│   ├── errorHandler.js       # Request ID, logging, error envelope
│   └── rateLimiter.js        # Fixed-window in-memory rate limiter
├── routes/
│   └── premium-routes.js     # x402-protected premium endpoints
├── stellar/
│   └── wallet.js             # Stellar SDK helpers (balance, tx, payment)
├── storage/
│   └── run-history.js        # In-memory and file-backed run history
├── config.js                 # App configuration from env
├── logger.js                 # Structured JSON logger
├── pricing.config.js         # Centralized pricing for all premium endpoints
├── pricing.validator.js      # Startup pricing validation
├── requestValidation.js      # Express validation middleware
└── server.js                 # Express app entry point

scripts/                      # CLI utilities and demo tools (not loaded by server)
├── demo.js                   # End-to-end demo runner
├── demo-preflight.js         # Pre-demo readiness checks
├── setup-wallets.js          # Generate and fund Stellar testnet wallets
├── setup-usdc.js             # Add USDC trustlines
├── record-demo-video.js      # Capture website demo video (Playwright)
├── record-demo.js            # Alternative recorder (Puppeteer)
├── generate-demo-voiceover.js# Generate narration audio
├── render-narrated-demo.js   # Render full narrated demo video
├── convert-to-mp4.js         # Convert recording output to mp4
└── convert-webp.py           # Convert webp assets

tests/
├── settlement-header.test.js              # Unit: x402 settlement header parser
├── orchestrator.budget.test.js            # Unit: budget guardrail logic
├── api.validation.test.js                 # Unit: request validation middleware
├── premium-endpoints.integration.test.js  # Integration: premium route flow
├── pricing.integration.test.js            # Integration: pricing config
├── pricing.validator.test.js              # Unit: pricing validator
└── security.integration.test.js          # Integration: auth and rate limiting

public/
├── index.html                # Semantic HTML shell (~150 lines)
└── assets/
    ├── css/
    │   ├── variables.css     # Design tokens & CSS reset
    │   ├── sidebar.css       # Navigation sidebar
    │   ├── layout.css        # Page structure & responsive grid
    │   ├── components.css    # Reusable UI components
    │   └── pages.css         # Page-specific styles
    └── js/
        ├── init.js           # App bootstrap
        ├── navigation.js     # Client-side routing
        ├── sse.js            # Real-time event stream
        ├── orchestration.js  # Task submission and execution
        ├── rendering.js      # Result rendering
        ├── budget.js         # Budget slider
        ├── agents.js         # Agent registry display
        ├── wallet.js         # Wallet info display
        └── pages.js          # Page content loading
```

---

## Security

Before committing or pushing:

1. **Never** commit `.env` or any file containing wallet secrets
2. Rotate any key that was ever printed in logs, screenshots, or recordings
3. Only `.env.example` should be in version control
4. Run `git diff --staged` before every commit to catch accidental secrets
5. Ensure no private keys appear in docs, demo videos, or commit history

This repo ships with:
- Secret-safe `.gitignore` defaults
- GitHub Actions secret scanning (`.github/workflows/secret-scan.yml`)

---

## Demo Acceptance Checklist

- [ ] `npm run preflight` passes all checks
- [ ] Live orchestration events appear in the dashboard during a run
- [ ] At least one transaction hash resolves on [Stellar Expert](https://stellar.expert)
- [ ] A low-budget run demonstrates step-skipping behavior
- [ ] Narrated demo video exported and reviewed

---

## Contributing

Open an issue or pull request. Before submitting, run:

```bash
npm run lint && npm run format
```

---

## License

[MIT](LICENSE)
