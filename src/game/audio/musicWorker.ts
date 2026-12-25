/// <reference lib="webworker" />
/**
 * Off-main-thread music synthesis. Receives { sampleRate, track }, returns the dry stereo
 * signal with its buffers transferred (zero-copy). Reverb + loop wrap happen on the main
 * thread via OfflineAudioContext (itself off-thread).
 */
import { synthesizeDry, type TrackId } from './music';

self.onmessage = (e: MessageEvent<{ sampleRate: number; track: TrackId }>) => {
  const dry = synthesizeDry(e.data.sampleRate, e.data.track);
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(dry, [dry.L.buffer, dry.R.buffer]);
};
