/// <reference types="vite/client" />
/**
 * Development-only switches, read once from the URL. In production builds `import.meta.env.DEV` is the
 * constant `false`, so every switch is `false` and the code behind it is removed by the bundler:
 * nothing here can be turned on in a shipped build.
 *
 * - `?unlockall`: every level and track is playable (progress isn't changed or saved).
 */
const params = import.meta.env.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;

export const DEV_UNLOCK_ALL = !!params?.has('unlockall');
