# Phase 10 — Performance, security and compatibility

## Implemented

### Performance
- Route-level code splitting for the lesson player, feature workspace, account page and AI tutor using React lazy loading and Suspense.
- Production build explicitly targets ES2020, splits CSS, omits source maps, reports compressed asset sizes and warns at a 650 KB chunk threshold.
- The initial HTML document includes responsive viewport, safe-area support and Arabic application metadata.
- Lesson progress loaded from local storage is now schema-checked before use; malformed or out-of-range values are ignored rather than trusted.

### Security
- A restrictive Content Security Policy is applied in the HTML document so it also applies to the embedded Capacitor WebView.
- Static-host response headers are supplied in `public/_headers`: MIME sniffing protection, clickjacking protection, referrer policy, microphone-only permissions policy and CSP.
- AI Edge Function CORS is restricted to configured `APP_ORIGIN` values plus the documented local development and Capacitor origins. Configure comma-separated exact origins when more than one production origin is required.
- AI request bodies are bounded, JSON content type is required, output calls have a 25-second timeout, and responses are marked `no-store`.
- The AI endpoint continues to validate Supabase sessions and enforce the per-user daily quota. Server-side keys remain outside the client.
- The vulnerable transitive `ws` dependency is pinned through npm overrides to the patched `8.23.0` release.
- CI audits production dependencies for high and critical advisories.

### Compatibility
- The web build targets ES2020 and retains the existing Capacitor 8 Android/iOS integration.
- The CSP allows HTTPS content and WebSocket connections needed by Supabase and the configured remote content source while disallowing inline scripts and eval.
- Microphone permission remains available to the app; camera and geolocation are not requested by the policy.

## Deployment notes

1. Set `APP_ORIGIN` to the exact production web origin. For multiple origins, use a comma-separated list without wildcard entries.
2. Keep `public/_headers` enabled on the static hosting provider. Providers that do not support the `_headers` convention must translate the same response headers into their own configuration.
3. Review the CSP if the deployment later adds a trusted external font, analytics, payment provider, image CDN or OAuth popup flow. Add only the required origin/directive rather than broadening the policy globally.
4. The HTML CSP meta policy protects the bundled Capacitor WebView as well as static web deployments. The response-header policy adds `frame-ancestors`, which cannot be delivered by a CSP meta element.

## Verification boundaries

- `npm run verify-platform-hardening` checks that the expected security and performance controls remain present.
- CI runs TypeScript, ESLint, production build and `npm audit --omit=dev --audit-level=high`.
- A dependency audit may identify advisories requiring a targeted upgrade; do not suppress findings without documenting the reason.
- This phase does not claim measured Core Web Vitals, real-device profiling, or a complete browser/device certification matrix. Those require deployed builds and manual testing on the target browsers and Android/iOS devices.
- CSP and CORS are defense-in-depth controls, not substitutes for authentication, authorization, RLS, input validation or server-side secret management.
