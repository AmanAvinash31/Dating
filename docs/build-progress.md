# Dating Platform — Build Progress

Last updated: 2026-12-18

This tracker separates implementation from verification. A feature is not production-ready merely because source files have been committed.

## Overall progress

**Estimated overall completion: 36%**

This is a planning estimate across the complete mobile application, backend, admin console, safety systems, payments, cloud operations, QA and launch. It is not a claim of production readiness.

| Workstream | Estimated completion | Evidence / remaining work |
|---|---:|---|
| Architecture and foundation | 85% | Monorepo, initial architecture, local Postgres/PostGIS + Redis compose, CI. Need lockfiles, environment hardening and deployment architecture. |
| Authentication and account security | 85% | Registration, email verification and password-reset APIs, public verification/reset web pages, mobile resend-verification and reset requests, Argon2id, refresh rotation, JWT and coordinated in-memory mobile access-token refresh. Need integration tests, abuse controls, production email setup and deep-link handoff. |
| Profiles and preferences | 84% | Profile CRUD, preference editor, mobile photo upload, presigned S3 transfer, Sharp decoding/re-encoding to sanitized WebP, EXIF stripping, human moderation gate, short-lived approved-photo URLs and age-assurance status surfaced during onboarding. Owner photo listing, primary selection and deletion APIs are now committed, with a durable cleanup queue for failed S3 deletes. Mobile photo gallery, moderation-state display, primary selection and deletion controls are now committed. Need a cleanup retry worker, provider-based age assurance, image moderation automation and end-to-end storage tests. |
| Discovery and matching | 82% | Eligibility filters, reciprocal preferences, swipe and mutual-match persistence, Flutter discovery cards, pass/like interactions and match feedback. Discovery displays only approved photos through short-lived signed URLs and now fails closed unless age assurance is verified. Provider integration remains a launch blocker. Need pagination/expiry handling, geospatial opt-in and product tuning. |
| Match management and chat | 80% | Flutter matches inbox and Socket.IO-enabled chat, REST-persisted messages, stable composite timestamp/UUID pagination, message reporting, block and unmatch controls. Backend unit tests cover access control, message trimming and pagination. Need reconnect/token refresh, receipts, notifications, retention controls and two-user end-to-end tests. |
| Safety and moderation | 62% | Member report/block/message-report APIs and mobile actions, staff-role authorization, pending-photo review queue, short-lived private previews, audited photo decisions, staff queue for user reports, audited triage/investigation/action/dismiss decisions, self-review conflict checks, sanitized image pipeline and fail-closed age assurance enforcement. Need provider-backed verification, case escalation, appeals, scam operations and policies. |
| Mobile application | 52% | Flutter welcome, registration/resend verification, sign-in/password-reset request, coordinated in-memory token refresh, secure logout, profile editor with age-gate notice, preferences, sanitized photo upload, discovery/swipes, matches inbox and Socket.IO-enabled chat with cursor-based history, message/member reporting, block and unmatch controls. Widget tests and analysis passed; Android debug APK build is running in CI. iOS compilation, deep-link handling, push notifications, deep-link handling and full QA remain. |
| Admin dashboard | 42% | Staff sign-in, in-memory access token handling, pending-photo review queue, temporary private previews, approve/reject actions, open member safety-report queue and audited triage/investigation/action/dismiss workflow; public email-verification and password-reset pages. Admin CI passed for the expanded report queue. Member/support tools, analytics, MFA/SSO and broader audit views remain. |
| AI compatibility and fraud detection | 5% | Architecture direction only. Feature engineering, model evaluation, human review and monitoring remain. |
| Payments and subscriptions | 0% | Not implemented. |
| Cloud deployment and launch readiness | 5% | Local compose and CI foundation. Cloud infrastructure, observability, backups, security review and release validation remain. |

## Verification rules

- **Committed:** code and/or migration is present on the main branch.
- **CI passed:** the corresponding GitHub Actions build completed successfully.
- **Integration tested:** behavior was tested against real service dependencies.
- **Production ready:** security, resilience, observability, operational, legal and release acceptance criteria are met.

Do not count a workstream as production-ready without evidence for all applicable checks.

## Implemented backend and client scope

- Identity, authentication, email verification, password recovery and refresh-session rotation.
- Public web pages to consume verification and password-reset links; mobile resend and reset request actions.
- Profile and preference APIs with Flutter editors and visible age-assurance status.
- Private S3 profile-photo uploads; server-side image decoding, size/dimension enforcement, orientation normalization, WebP re-encoding and EXIF stripping.
- Owner-scoped photo listing, primary-photo selection restricted to approved images, photo deletion and a durable S3 cleanup queue when object deletion fails.
- Human photo moderation, audit events and short-lived signed URLs for approved photos only.
- Next.js staff console with sign-in, pending-photo queue, temporary private previews and approve/reject actions.
- Member safety-report API, mobile report actions from discovery and chat, and staff-only report queue with audited resolution decisions.
- Discovery eligibility, mutual preferences, swipe and match persistence; discovery fails closed until age assurance is verified.
- Match listing and Flutter chat using REST persistence plus authenticated Socket.IO live delivery.
- Composite timestamp/UUID message pagination and Flutter older-history loading.
- Blocking, unmatching and message-report submission, surfaced in the mobile chat UI.
- API unit tests for messaging pagination, validation, member reporting and age-assurance gating.

## Latest verification snapshot

- API build and Jest tests passed for age-assurance gating, message pagination and the initial member-report/moderation service implementation. The member-report moderation API CI passed, including the staff conflict-of-interest guard. The new profile-photo lifecycle commits have API CI runs queued/in progress; no pass is claimed yet.
- Admin CI passed for the staff photo queue, public email-verification/password-reset pages and member safety-report queue.
- Flutter analysis and widget tests passed for the current member flow. Android debug APK compilation is running with Java 17 pinned; the earlier failure was traced to JDK 25 being incompatible with the Kotlin version parser. A newer mobile run includes member-report actions.
- Migration 0009 has been committed but has not been applied to a live database. No live AWS bucket, full two-user end-to-end journey, iOS compilation, app-store release or production deployment has been validated.

## Next milestones

1. Complete Android debug APK build and latest mobile/API CI; validate a two-user realtime chat and member-report flow.
2. Apply and verify migrations in a staging database; integrate an approved age-assurance provider before enabling discovery.
3. Add secure email-verification deep-link handoff, cleanup-queue retry worker and expired-photo URL refresh.
4. Add typing indicators, read receipts and push notifications.
5. Expand admin tools to appeals, support, account actions and operational analytics.
6. Implement bot/scam signals with human review, then subscription entitlements and compliant payments.
7. Provision staging/production cloud infrastructure and complete security, privacy, load and recovery testing.
