# API service

NestJS API foundation. Current endpoint: `GET /v1/health`.

## Run locally

From repository root:

```bash
docker compose up -d
cd services/api
npm install
npm run start:dev
```

Copy the root `.env.example` to `.env` and load it in your shell before starting the API. Database connectivity and migrations are not wired into this first scaffold yet.

## Module boundaries planned

Identity, profiles, preferences, discovery, compatibility, matching, messaging, safety, moderation, subscriptions, notifications, and admin. Each module owns its domain logic and persistence interface.
