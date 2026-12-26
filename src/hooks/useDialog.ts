import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const focusablesIn = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.closest('[inert]') && el.getClientRects().length > 0);

export interface DialogOptions {
  /** Called on Escape. Omit to ignore Escape (e.g. a dialog with no sensible "dismiss"). */
  onEscape?: () => void;
  /** Modal dialogs trap Tab and make everything behind them inert. Default true. */
  modal?: boolean;
  /** Selector (inside the dialog) for the control to focus first; defaults to the first focusable. */
  initialFocus?: string;
}

/**
 * Accessible dialog behaviour for a container ref:
 * - moves focus into the dialog on open and restores it to the opener on close
 * - Tab / Shift+Tab wrap inside the dialog (modal)
 * - Escape calls `onEscape`
 * - everything outside the dialog is `inert` while it is open (modal), except `[data-keep-active]`
 *
 * Give the element `role="dialog"` (or `alertdialog`), `aria-modal`, `aria-labelledby` and `tabIndex={-1}`.
 */
export function useDialog(ref: RefObject<HTMLElement | null>, { onEscape, modal = true, initialFocus }: DialogOptions = {}) {
  const escape = useRef(onEscape);
  escape.current = onEscape;

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    // Focus: explicit target, else the first control, else the dialog itself.
    const target = (initialFocus && root.querySelector<HTMLElement>(initialFocus)) || focusablesIn(root)[0] || root;
    target.focus({ preventScroll: true });

    // Inert background: siblings of the dialog and of each ancestor up to <body>.
    const inerted: HTMLElement[] = [];
    if (modal) {
      for (let node: HTMLElement | null = root; node && node !== document.body; node = node.parentElement) {
        for (const sib of node.parentElement?.children ?? []) {
          if (sib === node || !(sib instanceof HTMLElement) || sib.hasAttribute('inert')) continue;
          if (sib.matches('[data-keep-active], script, style') || sib.querySelector('[data-keep-active]')) continue;
          sib.setAttribute('inert', '');
          inerted.push(sib);
        }
      }
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && escape.current) {
        e.preventDefault();
        e.stopPropagation();
        escape.current();
      } else if (e.key === 'Tab' && modal) {
        const items = focusablesIn(root);
        if (items.length === 0) {
          e.preventDefault();
          return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && (active === first || active === root || !root.contains(active))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (active === last || !root.contains(active))) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);

    return () => {
      document.removeEventListener('keydown', onKey, true);
      for (const el of inerted) el.removeAttribute('inert');
      // Restore focus to the opener if it is still on the page.
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, modal, initialFocus]);
}
