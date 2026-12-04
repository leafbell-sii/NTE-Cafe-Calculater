import { optimize, type OptimizeInput, type OptimizeOutput } from './optimize';

export interface OptimizeWorkerRequest {
  id: number;
  input: OptimizeInput;
}

export type OptimizeWorkerResponse =
  | { id: number; ok: true; output: OptimizeOutput }
  | { id: number; ok: false; error: string };

globalThis.addEventListener('message', (event: MessageEvent<OptimizeWorkerRequest>) => {
  const { id, input } = event.data;
  try {
    const output = optimize(input);
    const res: OptimizeWorkerResponse = { id, ok: true, output };
    globalThis.postMessage(res);
  } catch (err) {
    const res: OptimizeWorkerResponse = {
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
    globalThis.postMessage(res);
  }
});
