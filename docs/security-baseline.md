# Security and privacy baseline

This is a minimum engineering baseline, not a certification or completed security review.

- Require verified server-side authentication and authorization on every protected route.
- Use short-lived access tokens and rotating, revocable refresh sessions; store mobile secrets in platform secure storage.
- Hash passwords with Argon2id (or a reviewed equivalent); never log credentials, tokens, verification codes, or private message bodies.
- Enforce rate limits and abuse controls on login, signup, OTP, discovery, messaging, reporting, and payment-related endpoints.
- Validate and normalize all input; use parameterized database access.
- Apply least-privilege database and cloud identities; separate staging and production.
- Encrypt transport and managed storage; manage keys and secrets outside source control.
- Keep private media private; use short-lived signed URLs and malware/content moderation pipelines.
- Record auditable admin actions. Require MFA for privileged operators and restrict access by role.
- Provide block, report, unmatch, appeal, account deletion, and data export workflows.
- Minimise collection and retention of precise location, identity documents, and sensitive profile data.
- Do not store raw card numbers or CVV. Verify store purchase receipts server-side and make entitlement updates idempotent.
- Behavioral risk scores and bot/scam heuristics are review signals only, never the sole basis for irreversible enforcement; require documented human review and an appeal path.
- Do not retain raw message text in risk telemetry; use keyed fingerprints, short retention windows and a documented deletion job.
- Maintain incident response, breach assessment, backup/restore, vulnerability management, and penetration-test processes.

Before launch: complete a jurisdiction-specific privacy and safety review, threat model, dependency and secret scans, independent penetration test, and disaster-recovery exercise.
