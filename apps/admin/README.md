# Dating Operations Console

The Next.js staff console provides human photo moderation, member-safety report review and behavioral trust-risk case review. Risk cases are triage signals, not automated bans; moderators must document investigation, clearance or action decisions. Staff can triage, investigate, action or dismiss reports; closure requires an internal resolution note, and all decisions are audited.

## Local development

1. Start the API and database by following the repository and API setup guides.
2. Copy `.env.example` to `.env.local`.
3. Set `NEXT_PUBLIC_API_BASE_URL` to the API origin (for example, `http://localhost:3000`).
4. Install dependencies with `npm install`.
5. Start the console with `npm run dev` and open `http://localhost:3001`.

Sign in with an active, email-verified staff account. The API enforces the `moderator` or `admin` role; hiding UI controls is not used as an authorization boundary.

## Security notes

- The short-lived access token is held in component memory, not localStorage or sessionStorage.
- The refresh token is issued by the API as an HttpOnly cookie.
- The API must be configured with the exact admin origin in `CORS_ORIGINS`.
- Use HTTPS in deployed environments and keep the admin console and API on a same-site origin arrangement compatible with the refresh cookie's SameSite policy.
- Private photo previews are short-lived signed URLs. Do not copy them into tickets, analytics, or logs.
- Production staff access should require MFA/SSO, staff account lifecycle controls and access reviews. Those controls are not yet implemented by this starter console.
