# API service

NestJS API foundation. Current endpoints:
- `GET /v1/health`
- `POST /v1/auth/register` (validates adult age and creates a pending account)
- `POST /v1/auth/login` (requires active account and verified email)
- `POST /v1/auth/refresh` (rotates opaque refresh token)
- `POST /v1/auth/logout`

## Run locally

From repository root:

```bash
cp .env.example .env
# Set a unique JWT_ACCESS_SECRET in .env
docker compose up -d
cd services/api
npm install
npm run start:dev
```

Apply SQL migrations manually in filename order for this early phase. The migration runner is not wired in yet. Email delivery is not simulated: registration creates a pending account and sign-in remains blocked until a verified email workflow is implemented.

## Security notes

Passwords use Argon2id. Refresh tokens are random opaque values stored only as SHA-256 hashes and rotated on refresh. The refresh cookie is HttpOnly and SameSite=Strict. Production deployments must enforce HTTPS, configure secure cookie settings, rate limits, monitoring, and a real email verification provider. Access-token route guards, CSRF strategy, account recovery, and automated security tests remain to be implemented.

## Email verification and password recovery

The API supports:

- `POST /v1/auth/verify-email` with `{ "email": "...", "token": "..." }`
- `POST /v1/auth/resend-verification` with `{ "email": "..." }`
- `POST /v1/auth/request-password-reset` with `{ "email": "..." }`
- `POST /v1/auth/reset-password` with `{ "token": "...", "password": "..." }`

Tokens are generated with cryptographically secure randomness, stored only as SHA-256 hashes, expire, and are single-use. Password reset revokes all active refresh sessions. Recovery responses do not reveal whether an email address has an account.

Email delivery uses the Resend API. Configure `RESEND_API_KEY`, `EMAIL_FROM` (a verified sender), and `PUBLIC_APP_URL`. Without these settings the API deliberately does not expose verification/reset tokens; registration remains pending and email delivery reports `provider_not_configured`. Apply migrations in numerical order before deploying.

## Profile onboarding

After successful email verification and login, clients can use the bearer access token:

- `GET /v1/profiles/me` — retrieve the signed-in user's profile.
- `PUT /v1/profiles/me` — create or update the signed-in user's profile.

Example request:

```json
{
  "displayName": "Alex",
  "bio": "Coffee, hiking, and live music.",
  "genderIdentity": "Prefer not to say",
  "visibility": "discoverable"
}
```

Profile writes are scoped to the authenticated token subject; clients cannot supply another user's ID. A profile is private to its owner at this stage; discovery and media upload are separate milestones.
