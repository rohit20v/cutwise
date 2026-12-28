import { afterEach, describe, expect, it, vi } from 'vitest';
import { prefersReducedMotion, subscribeReducedMotion } from '../../src/hooks/motion';
import { progress, sanitizeData } from '../../src/game/progression/ProgressManager';

afterEach(() => {
  progress.updateSettings({ motion: 'system' });
  vi.unstubAllGlobals();
});

const os = (matches: boolean) => vi.stubGlobal('matchMedia', () => ({ matches, addEventListener() {}, removeEventListener() {} }));

describe('Motion setting', () => {
  it('is sanitized: unknown values fall back to "system"', () => {
    const settings = (motion: unknown) => sanitizeData({ version: 1, levels: {}, settings: { motion } }).settings.motion;
    expect(settings('reduce')).toBe('reduce');
    expect(settings('system')).toBe('system');
    expect(settings('fast')).toBe('system');
    expect(settings(1)).toBe('system');
    expect(sanitizeData({ version: 1, levels: {} }).settings.motion).toBe('system');
  });

  it('prefersReducedMotion is the system setting OR the in-app one', () => {
    os(false);
    expect(prefersReducedMotion()).toBe(false);
    progress.updateSettings({ motion: 'reduce' });
    expect(prefersReducedMotion()).toBe(true);
    progress.updateSettings({ motion: 'system' });
    os(true);
    expect(prefersReducedMotion()).toBe(true);
  });

  it('subscribers hear about a setting change and can unsubscribe', () => {
    os(false);
    const fn = vi.fn();
    const off = subscribeReducedMotion(fn);
    progress.updateSettings({ motion: 'reduce' });
    expect(fn).toHaveBeenCalled();
    fn.mockClear();
    off();
    progress.updateSettings({ motion: 'system' });
    expect(fn).not.toHaveBeenCalled();
  });
});
