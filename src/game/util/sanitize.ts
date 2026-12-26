/** Helpers for validating untrusted data (saved JSON) and reading/writing it in localStorage. */

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Own property only (never the prototype chain). */
export const own = (o: Record<string, unknown>, k: string): unknown => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);

/** Finite number clamped to [lo, hi]; `fallback` for anything else. */
export const clampNum = (v: unknown, lo: number, hi: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;

/** As `clampNum`, rounded to an integer. */
export const clampInt = (v: unknown, lo: number, hi: number, fallback: number): number => Math.round(clampNum(v, lo, hi, fallback));

/** Parsed JSON from localStorage, or undefined when missing, oversized, unparsable or storage is unavailable. */
export function loadJson(key: string, maxBytes: number): unknown {
  try {
    const text = globalThis.localStorage?.getItem(key);
    return !text || text.length > maxBytes ? undefined : JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Writes JSON to localStorage; false if it is too large or storage is unavailable/full. */
export function saveJson(key: string, value: unknown, maxBytes = 1_000_000): boolean {
  try {
    const text = JSON.stringify(value);
    if (text.length > maxBytes) return false;
    globalThis.localStorage?.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}
