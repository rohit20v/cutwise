import { renderCard, type CardInfo } from './card';
import { progress } from '../progression/ProgressManager';
import { equippedTitleName } from '../meta/titles';
import { shareFileName, shareText } from './layout';

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled' | 'failed';

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Renders the result card and offers it through the native share sheet, or downloads it. */
export async function shareResult(info: CardInfo): Promise<ShareOutcome> {
  try {
    const blob = await renderCard({ ...info, title: equippedTitleName(progress.meta) });
    const name = shareFileName(info.label);
    const file = new File([blob], name, { type: 'image/png' });
    const r = info.result;
    const data: ShareData = { files: [file], text: shareText(info.label, r.cuts, r.stars, r.underPar) };
    if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share(data);
        return 'shared';
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
        // Share failed for another reason (e.g. no user activation left after rendering): download instead.
      }
    }
    download(blob, name);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}
