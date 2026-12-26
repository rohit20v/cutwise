/// <reference lib="webworker" />
/**
 * Off-main-thread music rendering: synthesis, reverb (FFT convolution), mix and loudness all run here.
 * Replies with the final [baseL, baseR, lead] channels, transferred (zero-copy); the page only wraps
 * them in AudioBuffers.
 */
import { renderChannels, type TrackId } from './music';

const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = (e: MessageEvent<{ sampleRate: number; track: TrackId }>) => {
  const chans = renderChannels(e.data.sampleRate, e.data.track);
  scope.postMessage(chans, chans.map((c) => c.buffer));
};
