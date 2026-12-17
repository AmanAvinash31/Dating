# Dating Platform — Build Progress

Last updated: 2026-12-18

## Workspace preview setup

- Added a Codespaces dev container with Node.js 22, Docker support and forwarded API/admin/database ports.
- Added first-run setup to install API/admin dependencies, create a local-only environment file with a generated JWT secret, and start PostgreSQL/PostGIS + Redis.
- Added an idempotent local migration runner with a schema migration ledger.
- Added a Codespaces guide. The workspace itself has not yet been created or launched; a user must create the Codespace from GitHub.

This tracker separates implementation from verification. A feature is not production-ready merely because source files have been committed.

## Overall progress

**Estimated overall completion: 39%**

This is a planning estimate across the complete mobile application, backend, admin console, safety systems, payments, cloud operations, QA and launch. It is not a claim of production readiness.

| Workstream | Estimated completion | Evidence / remaining work |
|---|---:|---|
| Architecture and foundation | 85% | Monorepo, initial architecture, local Postgres/PostGIS + Redis compose, CI. Need lockfiles, environment hardening and deployment architecture. |
| Authentication and account security | 85% | Registration, email verification and password-reset APIs, public verification/reset web pages, mobile resend-verification and reset requests, Argon2id, refresh rotation, JWT and coordinated in-memory mobile access-token refresh. Need integration tests, abuse controls, production email setup and deep-link handoff. |
| Profiles and preferences | 90% | Profile CRUD, preference editor, six-photo cap, mobile photo upload, Sharp sanitization, EXIF stripping, human moderation gate, short-lived approved-photo URLs, photo gallery/status display, primary selection and deletion. Failed S3 deletes are recorded and retried by a five-minute worker using SKIP LOCKED. Need provider-based age assurance, image moderation automation and end-to-end storage tests. |
| Discovery and matching | 82% | Eligibility filters, reciprocal preferences, swipe and mutual-match persistence, Flutter discovery cards, pass/like interactions and match feedback. Discovery displays only approved photos through short-lived signed URLs and now fails closed unless age assurance is verified. Provider integration remains a launch blocker. Need pagination/expiry handling, geospatial opt-in and product tuning. |
| Match management and chat | 80% | Flutter matches inbox and Socket.IO-enabled chat, REST-persisted messages, stable composite timestamp/UUID pagination, message reporting, block and unmatch controls. Backend unit tests cover access control, message trimming and pagination. Need reconnect/token refresh, receipts, notifications, retention controls and two-user end-to-end tests. |
| Safety and moderation | 66% | Member report/block/message-report APIs and mobile actions, staff-role authorization, pending-photo review queue, short-lived private previews, audited photo decisions, staff queue for user reports, audited triage/investigation/action/dismiss decisions, self-review conflict checks, sanitized image pipeline and fail-closed age assurance enforcement. Need provider-backed verification, case escalation, appeals, scam operations and policies. |
| Mobile application | 55% | Flutter welcome, registration/resend verification, sign-in/password-reset request, coordinated in-memory token refresh, secure logout, profile editor with age-gate notice, preferences, six-photo gallery with moderation status, primary selection/deletion, sanitized photo upload, discovery/swipes, matches inbox and Socket.IO-enabled chat with cursor-based history, message/member reporting, block and unmatch controls. Earlier widget tests passed, but the latest gallery screen initially failed analysis on trailing-comma lint rules; a formatting fix is committed and the fresh Flutter analysis/test/APK workflow is running. iOS compilation, deep-link handling, push notifications and full QA remain. |
| Admin dashboard | 48% | Staff sign-in, in-memory access token handling, photo moderation, member safety-report queue and behavioral risk-case queue with audited human decisions; public email-verification and password-reset pages. Admin CI passed for the report queue; trust-risk queue CI is pending. Member/support tools, appeals, analytics, MFA/SSO and broader audit views remain. |
| AI compatibility and fraud detection | 18% | Deterministic bot-risk signals for swipe velocity and repetitive/high-volume messaging, keyed message fingerprints, suspicious-link and payment-solicitation pattern flags, risk-case persistence and staff human-review queue/audit. An ordinary external link alone is not flagged. No automated bans. Need device integrity/farm signals, coordinated fake-account detection, model calibration, appeals and evaluation. This is not a complete fraud solution. |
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
- Initial bot/scam-risk monitoring: swipe/message activity windows, HMAC message fingerprints (no raw message text in trust telemetry), suspicious-link/payment-solicitation pattern flags, risk cases, staff review actions and audit history; no automatic suspension or permanent bans.
- Discovery eligibility, mutual preferences, swipe and match persistence; discovery fails closed until age assurance is verified.
- Match listing and Flutter chat using REST persistence plus authenticated Socket.IO live delivery.
- Composite timestamp/UUID message pagination and Flutter older-history loading.
- Blocking, unmatching and message-report submission, surfaced in the mobile chat UI.
- API unit tests for messaging pagination, validation, member reporting, age-assurance gating and HMAC-based behavioral risk scoring.
- Initial behavioral trust pipeline records swipe/message activity, opens risk cases for velocity/repetition patterns and exposes human-review decisions to staff; no automated bans are applied.

## Latest verification snapshot

- Added deterministic message-risk detection for external links combined with money requests and shortened links. A plain external link by itself is not enough to open a case. New unit tests cover both cases; the API CI triggered by these commits is pending.

- API CI passed for HMAC-based behavioral risk signals, human-review risk cases, age-assurance gating, stable message pagination, member reporting and the scheduled S3 media cleanup worker. This includes NestJS build and Jest tests.
- Admin CI passed for photo moderation, public email-verification/password-reset pages, member safety reports and the human-reviewed trust-risk case queue.
- Latest Flutter CI passed dependency resolution, analysis and widget tests for the photo gallery/management flow, but the Android debug APK build failed because the runner did not have NDK 28.2.13676358 installed. A workflow fix now explicitly accepts Android SDK licences and installs that NDK before building; the retry is running. The workflow uploads a seven-day artifact after a successful build.
- Migrations 0010 and 0011 add media cleanup and behavioral trust-risk tables; they have not been applied to a live database. No live AWS bucket, two-user end-to-end journey, iOS compilation, app-store release or production deployment has been validated.

## Next milestones

1. Complete Android debug APK build and verify latest gallery/deletion CI.
2. Verify the consolidated behavioral risk queue and test two-user realtime chat/report journeys.
3. Add a scheduled worker for media cleanup jobs and apply migrations in a staging database.
4. Integrate an approved age-assurance provider before enabling discovery.
5. Expand scam detection to device integrity and coordinated fake-account patterns, with calibrated human review and appeals.
6. Add secure email-verification deep-link handoff, expired-photo URL refresh, multi-image discovery gallery and push notifications.
7. Expand admin tools to appeals, support, account actions and operational analytics.
8. Implement subscription entitlements, compliant payments and production cloud infrastructure; complete security, privacy, load and recovery testing.
