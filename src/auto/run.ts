import type { ArrangeInput, Proposal } from './arrange';

let worker: Worker | null = null;
let job = 0;

/** Startet die Suche im Hintergrund (Web Worker) – die Oberfläche bleibt flüssig. */
export function runArrange(input: ArrangeInput, onProgress: (p: number) => void): { promise: Promise<Proposal[]>; cancel: () => void } {
  worker?.terminate();
  worker = new Worker(new URL('./worker.ts', import.meta.url), {
    type: 'module',
  });
  const id = ++job;
  const w = worker;
  let reject: (e: Error) => void = () => {};
  const promise = new Promise<Proposal[]>((resolve, rej) => {
    reject = rej;
    w.onmessage = (
      e: MessageEvent<{
        job: number;
        progress?: number;
        proposals?: Proposal[];
      }>,
    ) => {
      if (e.data.job !== id) return;
      if (e.data.proposals) {
        resolve(e.data.proposals);
        w.terminate();
        if (worker === w) worker = null;
      } else if (e.data.progress != null) onProgress(e.data.progress);
    };
    w.onerror = (e) => rej(new Error(e.message || 'Fehler bei der Berechnung'));
  });
  w.postMessage({ ...input, job: id });
  return {
    promise,
    cancel: () => {
      w.terminate();
      if (worker === w) worker = null;
      reject(new Error('abgebrochen'));
    },
  };
}
