/**
 * Side-effect imports that must run before PixiJS creates a renderer.
 * Owned by the security pass (CSP compatibility). Kept separate so it stays in the lazy game chunk.
 */
// CSP-safe shader/uniform codegen (replaces `new Function`, so no 'unsafe-eval' is needed).
import 'pixi.js/unsafe-eval';

export {};
