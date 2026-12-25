# Compatibility

## Support matrix

| Platform | Minimum | Notes |
|---|---|---|
| iOS Safari / WKWebView (Capacitor) | 15.4 | Module workers need 15+, `AudioBuffer` ctor 14.1+ (shimmed) |
| Android Chrome / WebView | 100 | |
| Desktop Chrome / Edge / Firefox | last 2 years | Firefox module workers need 114 (else main-thread fallback) |
| Desktop Safari | 15.4 | |

`vite.config.ts` `build.target`: `es2021, safari15, chrome100, firefox100, edge100`. The built output was
checked: only ES2021 logical assignment (`??=` etc.) appears, no lookbehind regex or class static blocks.

## Degrades gracefully

- **No WebGL / context creation fails / low memory:** `GameCanvas` shows "This device couldn't start the game board" with
  *Try again*, logs once, and the rest of the app keeps working. Pixi preference is `['webgl','webgpu']`.
- **WebGL context lost/restored:** Pixi prevents default and re-uploads; `GameRenderer` re-renders on `webglcontextrestored`.
- **Resolution:** capped at 2 when `navigator.deviceMemory <= 4`, otherwise 2.5.
- **No Web Audio:** all sound calls are silent no-ops. **No OfflineAudioContext:** music is skipped, SFX still work.
- **No / failing module Worker:** music synthesis falls back to the main thread if `new Worker` throws, errors, or
  does not answer within 4 s.
- **Old Safari audio APIs:** `webkitAudioContext`, `webkitOfflineAudioContext`, `createBuffer` instead of `new AudioBuffer`,
  `getChannelData().set` instead of `copyToChannel`, and the `oncomplete` form of `startRendering()` (`src/game/platform/support.ts`).
- **No `navigator.vibrate`** (all iOS Safari): haptics are no-ops; wrapped in try/catch for sandboxed iframes.
- **Wood textures:** 1024² (power of two), so `repeat` addressing is valid on WebGL1.

## Platform quirks

- **iOS audio unlock:** only some gestures unlock audio. `App.tsx` listens (capture, passive, kept attached) to
  `pointerdown`, `touchend`, `click` and `keydown`; each calls `audio.unlock()`, which resumes a non-running context.
- **`interrupted` state (iOS):** phone calls, Siri etc. leave the context `interrupted`; it is resumed on the next
  gesture and when the page becomes visible again.
- **Silent switch:** we deliberately do *not* set `navigator.audioSession.type = 'playback'`. Web Audio therefore follows
  the default behaviour, i.e. the ringer switch mutes the game. That is intended for a casual game.
- **Android back button (Capacitor):** by default it exits the app from any screen. Handling it (pop route / close
  dialog) needs `@capacitor/app` (`App.addListener('backButton', …)`); not installed, so not implemented.
- **Safe areas:** `--safe-*` custom properties wrap `env(safe-area-inset-*)` in `global.css`; `index.html` needs
  `viewport-fit=cover` for them to be non-zero. Layout heights use `100%` on `html, body, #root`, not `100vh`.
- **`vh` units still in CSS** (iOS Safari `vh` is the *large* viewport, so these can overflow when the URL bar is shown):
  `global.css:819` `max-height: 92vh`, `backdrop.css:41` `max-height: 56vh`; low risk: `global.css:290` `margin-top: 4vh`,
  `global.css:306` `margin: 6vh auto 0`. Prefer `dvh` with a `vh` fallback or `%`.
