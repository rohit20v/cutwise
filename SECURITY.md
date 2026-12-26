# Security

## Threat model

CUTWISE is an offline-first puzzle game. It has no backend, no accounts, no analytics and makes no network requests beyond loading its own static assets. It stores no personal data: the only persisted state is level progress and settings in `localStorage` (`cutwise.progress.v1`).

The realistic risks are therefore:

- **Script injection / third-party content** (XSS via a compromised host, injected markup, malicious extension). Mitigated by a strict CSP.
- **Tampered local storage** (user edits, extensions, other scripts on the same origin). The saved JSON is treated as untrusted.
- **Poisoned service-worker cache** (serving the wrong or cross-origin content offline).
- **Clickjacking / MIME sniffing** when hosted on the web (static-host headers).

Out of scope: cheating. Progress is local and trivially editable by its owner; we only guarantee that edited data cannot crash the app or break the page.

## What is hardened

- **CSP** via `<meta http-equiv>` in `index.html` (applies on web and in Capacitor shells).
- **PixiJS** imports `pixi.js/unsafe-eval` (`src/game/rendering/pixiSetup.ts`), its CSP-safe shader/uniform code generation, so `'unsafe-eval'` is not needed. The production bundle contains no `eval`/`new Function`.
- **Zoom** is allowed (no `maximum-scale`/`user-scalable=no`, WCAG 1.4.4). The game canvas blocks gestures itself with `touch-action: none`.
- **Saved progress** (`ProgressManager`): payloads over 256 KB are ignored; only known level ids are kept; numbers are finite and clamped (stars integer 0–3, scores/plays ≥ 0, volumes 0–1, waste 0–1); booleans are coerced; `musicTrack` must be a known id; unknown keys are dropped; `__proto__`/`constructor`/`prototype` are ignored and level maps are built on a null-prototype object. Corrupt data falls back to defaults and never throws.
- **Service worker** (`public/sw.js`): caches only same-origin GET responses with status 200 and type `basic`; never opaque or cross-origin responses; skips Range requests; the navigation fallback only serves a cached response if it is `text/html`. Registered with `{ scope: './' }`; registration failures are silent. Cache name is versioned (`cutwise-v2`) and old caches are deleted on activate.
- **Capacitor**: `capacitor.config.ts` sets no `server` block (no `url`, no `allowNavigation`, no cleartext); `allowMixedContent: false`, WebView debugging off. Android serves from `https://localhost`, iOS from `capacitor://localhost`; both are covered by `'self'`.
- **Dependencies**: `npm audit --omit=dev` reports 0 vulnerabilities; dev tools (vite, vitest, playwright, capacitor CLI) do not appear in the production bundle.

## CSP

```
default-src 'self'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob:; connect-src 'self';
object-src 'none'; base-uri 'self'; form-action 'none'; manifest-src 'self'
```

- `script-src 'self'`: no inline scripts, no `eval`.
- `worker-src 'self' blob:`: the music worker is a bundled module worker; `blob:` covers generated-audio/worker fallbacks.
- `media-src 'self' blob:`, `img-src … data: blob:`: generated audio is played from blob URLs; canvas textures/icons may use data/blob URLs.
- `style-src 'unsafe-inline'`: the only relaxation. React sets `style=""` attributes (dynamic sizing, CSS variables) and Pixi/DOM helpers set inline styles; CSP cannot allow style attributes without `'unsafe-inline'` (hashes don't cover them). Inline CSS cannot execute script, so the residual risk is limited to CSS-based UI redress/exfiltration, which is blunted by `connect-src`/`img-src` being same-origin.
- `object-src 'none'`, `base-uri 'self'`, `form-action 'none'`: remove plugin, base-tag and form-post vectors.

Directives that are ignored in a meta tag (`frame-ancestors`, plus the other headers) live in `public/_headers` (Netlify / Cloudflare Pages format): `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` (camera, mic, geolocation etc. disabled), `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `X-Frame-Options: DENY`, plus `no-cache` for `sw.js`/`index.html`. On other hosts, set the same headers in server config. Do not enable COEP unless needed.

## Reporting a vulnerability

Please report privately rather than opening a public issue: use GitHub's "Report a vulnerability" (private security advisory) on the repository, or contact the maintainer directly. Include steps to reproduce and the affected version. We aim to acknowledge reports within a few days.
