/// <reference lib="webworker" />
import { arrange, type ArrangeInput } from './arrange';

self.onmessage = (e: MessageEvent<ArrangeInput & { job: number }>) => {
  const { job, ...input } = e.data;
  const proposals = arrange(input, (p) => self.postMessage({ job, progress: p }));
  self.postMessage({ job, proposals });
};
