# Architecture baseline

## Goals

Build a reliable, privacy-preserving dating product for adults 18+. Prioritise safe interactions, explainable compatibility, operational visibility, and maintainable delivery.

## Initial topology

- Flutter mobile clients call a versioned HTTPS API.
- NestJS is a modular monolith with modules for identity, profiles, preferences, discovery, matching, messaging, safety, moderation, subscriptions, notifications, and administration.
- PostgreSQL is the system of record. PostGIS is used for coarse geographic matching only; exact coordinates are never exposed to other members.
- Redis is for short-lived cache, rate-limit counters, presence, and queue coordination—not the authoritative record of a match or payment.
- Object storage holds private media behind signed, short-lived access URLs and moderation checks.
- A separate Python service may later host ML inference. The API remains authoritative for access control and business decisions.
- Next.js admin is a separate application with strict role-based access and audited privileged actions.

## Design decisions

1. Start with a modular monolith; avoid premature microservices.
2. Use migrations as the only supported route for schema changes.
3. Use UUID identifiers and UTC timestamps.
4. Make state-changing endpoints idempotent where retries are possible.
5. Use an outbox pattern for reliable asynchronous events as workflows mature.
6. Never trust client-supplied identity, subscription status, moderation outcome, or compatibility score.
7. Keep safety controls available to free users.
8. Treat AI outputs as decision support. Do not permanently ban a member solely on an automated risk score.
9. Keep sensitive message content out of model training unless a clear, specific, revocable consent and retention policy is approved.

## Initial delivery sequence

- Phase 0: repository, local dependencies, coding standards, threat model.
- Phase 1: identity, session management, age gate/assurance integration design, profile and preferences.
- Phase 2: discovery, compatibility explanation, mutual matching, block/report.
- Phase 3: realtime messaging, notification delivery, media moderation.
- Phase 4: subscriptions, store billing validation, entitlements and reconciliation.
- Phase 5: admin operations, analytics, abuse detection, observability and launch hardening.

## Decisions still requiring product/legal approval

Launch jurisdictions, legal entity, age-assurance vendor, identity verification scope, data retention schedule, deletion/export workflows, moderation staffing and SLAs, payment providers, voice/video vendor, and AI data-use policy.
