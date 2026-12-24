# Webhook Sentinel

A full-stack **API uptime monitor** and **webhook debugger / replay tool**.

## Features (Planned)

- **API Uptime Monitoring**: Scheduled HTTP health checks with latency tracking, check history, and automatic incident open/resolve logic.
- **Webhook Ingestion & Debugging**: Public endpoint (`POST /api/hooks/:slug`) to capture, search, and inspect incoming JSON payloads and headers.
- **One-Click Replay**: Replay captured webhooks to their original or overridden target URL with latency, response logging, and retry/backoff support.
- **Dashboard**: Real-time KPI cards, latency charts, endpoint management, and webhook payload inspection.

## Tech Stack

- **Monorepo**: npm workspaces
- **`apps/web`**: React, Vite, TypeScript, Tailwind CSS, Recharts
- **`apps/api`**: Node.js, Express, TypeScript, Prisma ORM
- **`apps/worker`**: Background worker for scheduled health checks and webhook replay retries
- **Database**: PostgreSQL
- **`infra/`**: Docker Compose & multi-stage Dockerfiles
- **CI/CD**: GitHub Actions

## Repository Structure

```text
webhook-sentinel/
├── apps/
│   ├── api/        # Express + TypeScript + Prisma API
│   ├── web/        # React + Vite + Tailwind dashboard
│   └── worker/     # Polling loop & retry worker
├── infra/          # Docker Compose & Dockerfiles
├── .gitignore
├── package.json
└── README.md
```

## Quick Start

```bash
# Install workspace dependencies (after packages are scaffolded)
npm install

# Run workspace checks
npm run typecheck
npm run build
```

## License

MIT
