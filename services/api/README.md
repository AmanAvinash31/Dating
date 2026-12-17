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
