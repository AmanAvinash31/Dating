# Dating Mobile App

Flutter client foundation for account registration, sign-in and profile setup.

## Configure API access

The API base URL is supplied at build/run time with a Dart define:

```bash
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/v1
```

- Android emulator: `http://10.0.2.2:3000/v1` reaches the host machine.
- iOS simulator: usually `http://localhost:3000/v1`.
- Physical device: use the development machine's reachable LAN address and configure API CORS/network policy as appropriate.

Do not ship a development HTTP endpoint in a release build. Use HTTPS for staging and production.

## Current flow

1. Welcome screen offers registration or sign-in.
2. Registration collects email, password and date of birth, with an 18+ confirmation. The API remains authoritative for age validation.
3. The server sends an email verification link when the email provider is configured.
4. Verified users can sign in.
5. The profile setup screen reads and writes the authenticated profile API.\n6. Members can upload JPEG/PNG/WebP photos directly to private S3 storage using a short-lived presigned PUT URL; the API finalizes the upload and keeps it pending moderation.\n7. Discovery preferences are saved through the API, then the discovery screen loads eligible profiles, displays approved photos through short-lived signed GET URLs, and records pass/like actions. Mutual likes show match confirmation.

The Dio client retains the HttpOnly refresh cookie in an in-memory cookie jar during the app process. Access tokens are held in screen memory and are not written to persistent storage. This first iteration does not restore a session after the app process is terminated; the user signs in again. A production session manager, refresh/retry lifecycle, secure deep links and full age-assurance provider integration, profile-photo deletion/management, multiple-photo gallery navigation, and a full persistent session manager remain future work.

## Run checks

```bash
flutter pub get
flutter analyze
flutter test
```
