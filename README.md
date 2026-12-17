# Dating Platform

A safety-first, AI-assisted dating platform for adults (18+), built as a modular monorepo.

> **Status:** Foundation phase. This repository is not production-ready and must not be used with real users or payments until the security, privacy, safety, compliance, reliability, and release gates documented here are completed.

## Product principles

- Meaningful compatibility and intentional connections over engagement-maximising mechanics.
- Safety and privacy by design: age assurance, reporting, blocking, moderation, and account controls.
- Human review and appeals for consequential moderation decisions.
- No precise location disclosure to other members.
- Transparent consent and retention rules for sensitive data.
- Store-compliant mobile subscriptions; no raw payment-card data stored by this platform.

## Planned architecture

| Area | Initial technology |
|---|---|
| Android / iOS | Flutter + Dart |
| API and realtime gateway | NestJS + TypeScript |
| Primary data | PostgreSQL + PostGIS |
| Cache / ephemeral state | Redis |
| Media | S3-compatible object storage |
| Admin console | Next.js + TypeScript |
| AI services | Python + FastAPI, introduced behind explicit service boundaries |
| Infrastructure | AWS, Terraform, GitHub Actions |

The backend starts as a **modular monolith**. Services are split only when scale, isolation, or team ownership justifies it.

## Repository layout

```
apps/
  mobile/          Flutter client (foundation to follow)
  admin/           Next.js operations console (foundation to follow)
services/
  api/             NestJS modular API
  ai/              Python AI service (later phase)
database/
  migrations/      Versioned PostgreSQL migrations
docs/
  architecture.md
  security-baseline.md
infra/
  docker/          Local development dependencies
```

## GitHub Codespaces

See [docs/codespaces.md](docs/codespaces.md) for a prepared cloud development workspace with the API, staff console, PostgreSQL/PostGIS and Redis.

## Local development

Prerequisites: Node.js LTS, npm, Docker Compose, Flutter SDK (for mobile work), and PostgreSQL client tools.

1. Copy `.env.example` to `.env` and replace local-only values.
2. Start local dependencies: `docker compose up -d`.
3. Install API dependencies: `cd services/api && npm install`.
4. Run the API: `npm run start:dev`.

Never commit real credentials, signing keys, production URLs, or user data. Use GitHub Actions secrets / cloud secret management for deployment credentials.

## Delivery gates

1. Product, jurisdiction, age-assurance, privacy, and safety requirements approved.
2. Architecture, schema, migrations, API contracts, and threat model reviewed.
3. Automated tests, static analysis, dependency scanning, and secret scanning pass.
4. Independent security assessment and penetration test completed.
5. Payments tested end-to-end with idempotency, refunds, entitlement reconciliation, and store policy checks.
6. Load, backup/restore, disaster recovery, observability, and incident response validated.
7. App-store review and legal/compliance review completed for each launch market.

See [Architecture](docs/architecture.md) and [Security baseline](docs/security-baseline.md).

## Build progress

Track implementation, CI verification and remaining milestones in [docs/build-progress.md](docs/build-progress.md). Progress percentages are estimates across the complete product scope and are not production-readiness claims.

## Staff operations console

The Next.js moderation console lives in [apps/admin](apps/admin/README.md). It supports staff sign-in and photo review; use the setup guide to configure the API origin and CORS allowlist.
