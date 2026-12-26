/** DEV-only test provider: an in-app rewarded "ad" (see TestAdModal) and labelled banner placeholders. No network. */
import type { AdProvider, BannerSlot, RewardOutcome, RewardPlacement } from './ads';

export interface TestAdRequest {
  placement: RewardPlacement;
  resolve: (outcome: RewardOutcome) => void;
}

let pending: TestAdRequest | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** The rewarded request the modal should show right now, if any. */
export const testAdStore = {
  subscribe: (fn: () => void) => {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  },
  get: () => pending,
};

const hosts = new Map<BannerSlot, HTMLElement>();

export const testProvider: AdProvider = {
  name: 'test',
  rewardedReady: () => true,
  showRewarded: (placement) =>
    pending
      ? Promise.resolve('unavailable')
      : new Promise<RewardOutcome>((resolve) => {
          pending = {
            placement,
            resolve: (outcome) => {
              pending = null;
              notify();
              resolve(outcome);
            },
          };
          notify();
        }),
  supportsBanner: () => true,
  showBanner(slot, host) {
    if (!host) return;
    const box = document.createElement('div');
    box.className = 'ad-test';
    const w = slot === 'bottom' ? 320 : host.clientWidth >= 300 ? 300 : 160;
    const h = slot === 'bottom' ? 50 : 600;
    const title = document.createElement('strong');
    title.textContent = 'Test ad · no real ad network';
    const size = document.createElement('span');
    size.textContent = `${w}×${h}`;
    box.append(title, size);
    host.replaceChildren(box);
    hosts.set(slot, host);
  },
  hideBanner(slot) {
    hosts.get(slot)?.replaceChildren();
    hosts.delete(slot);
  },
};
