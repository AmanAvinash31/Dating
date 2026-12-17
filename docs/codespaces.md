# Run Dating in GitHub Codespaces

This repository includes a development container for the API and staff operations console. It does not deploy the product to production.

## Create the workspace

1. Open [AmanAvinash31/Dating](https://github.com/AmanAvinash31/Dating).
2. Select **Code → Codespaces → Create codespace on main**.
3. Wait for the dev container setup to finish. It installs the API/admin dependencies and starts local PostgreSQL/PostGIS and Redis.
4. In the Codespaces terminal, apply the local database migrations:

   ```bash
   bash scripts/migrate-local.sh
   ```

5. Start the API in one terminal:

   ```bash
   cd services/api
   npm run start:dev
   ```

6. Start the staff console in a second terminal:

   ```bash
   cd apps/admin
   npm run dev
   ```

7. Open the **Ports** tab and open port **3001**. The API health endpoint is available at `/v1/health` on port **3000**.

## What runs

- Port 3001: Next.js Dating Operations Console (staff photo moderation, safety reports and trust-risk review).
- Port 3000: NestJS API.
- Port 5432: local PostgreSQL with PostGIS.
- Port 6379: local Redis.

The Next.js server proxies browser requests from `/api-proxy` to the API on `127.0.0.1:3000`, avoiding cross-port browser-origin and cookie issues in Codespaces. Set `API_INTERNAL_URL` only if the API is running at a different address. The console requires a real, active, email-verified moderator/admin account. No staff account is seeded, and the local environment does not bypass staff authorization. Email delivery requires Resend credentials; private photo uploads require AWS S3 configuration. Those integrations are not simulated.

## Important scope and safety notes

- This workspace preview is the staff operations console, not the consumer dating experience.
- The consumer application is Flutter under `apps/mobile`; it is not served by the Next.js port.
- Local database migrations are applied by the script in numeric filename order and tracked in `public.schema_migrations`.
- The generated `.env` is local to the Codespace and must never be committed.
- Do not use real member data, production credentials, or real payments in this development workspace.
- This setup is for development only; it is not a production deployment.
