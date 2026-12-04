import { optimize, type OptimizeInput, type OptimizeOutput } from './optimize';
import type { OptimizeWorkerRequest, OptimizeWorkerResponse } from './optimize.worker';

/** Worker 호환 최소 인터페이스 (테스트에서 목 주입용) */
export interface WorkerLike {
  postMessage(message: OptimizeWorkerRequest): void;
  addEventListener(type: 'message', listener: (ev: MessageEvent<OptimizeWorkerResponse>) => void): void;
  addEventListener(type: 'error', listener: (ev: ErrorEvent) => void): void;
  terminate(): void;
}

type ResultHandler = (output: OptimizeOutput) => void;
type ErrorHandler = (error: Error) => void;

interface PendingJob {
  id: number;
  input: OptimizeInput;
  onResult: ResultHandler;
  onError?: ErrorHandler;
}

/**
 * 최적화 Web Worker 클라이언트.
 * - 계산 중 새 요청이 오면 중간 요청은 버리고 가장 최신 요청 1개만 대기시켜 큐 적체를 막는다.
 * - 구버전 응답(stale)은 무시한다.
 * - Worker를 지원하지 않는 환경에서는 동기 계산으로 폴백한다.
 */
export class OptimizeWorkerClient {
  private worker: WorkerLike | null = null;
  private nextId = 1;
  private latestId = 0;
  private inFlight: PendingJob | null = null;
  private queued: PendingJob | null = null;
  private disposed = false;

  constructor(private readonly createWorker: () => WorkerLike | null = defaultCreateWorker) {}

  run(input: OptimizeInput, onResult: ResultHandler, onError?: ErrorHandler): void {
    if (this.disposed) return;
    const id = this.nextId++;
    this.latestId = id;
    const job: PendingJob = { id, input, onResult, onError };

    const worker = this.ensureWorker();
    if (!worker) {
      // Worker 미지원 환경 폴백
      try {
        const output = optimize(input);
        if (!this.disposed && id === this.latestId) onResult(output);
      } catch (err) {
        if (!this.disposed && id === this.latestId) {
          onError?.(err instanceof Error ? err : new Error(String(err)));
        }
      }
      return;
    }

    if (this.inFlight) {
      // 계산 중이면 대기 슬롯을 최신 요청으로 덮어쓴다.
      this.queued = job;
      return;
    }

    this.dispatch(worker, job);
  }

  dispose(): void {
    this.disposed = true;
    this.inFlight = null;
    this.queued = null;
    this.worker?.terminate();
    this.worker = null;
  }

  private ensureWorker(): WorkerLike | null {
    if (this.worker) return this.worker;
    const w = this.createWorker();
    if (!w) return null;

    w.addEventListener('message', (ev: MessageEvent<OptimizeWorkerResponse>) => {
      if (this.disposed) return;
      const finished = this.inFlight;
      this.inFlight = null;

      const msg = ev.data;
      if (finished && msg.id === finished.id && msg.id === this.latestId) {
        if (msg.ok) finished.onResult(msg.output);
        else finished.onError?.(new Error(msg.error));
      }

      if (this.queued && this.worker) {
        const next = this.queued;
        this.queued = null;
        this.dispatch(this.worker, next);
      }
    });

    w.addEventListener('error', (ev: ErrorEvent) => {
      if (this.disposed) return;
      const failed = this.inFlight;
      this.inFlight = null;
      if (failed && failed.id === this.latestId) {
        failed.onError?.(new Error(ev.message || '최적화 Worker 오류'));
      }
      if (this.queued && this.worker) {
        const next = this.queued;
        this.queued = null;
        this.dispatch(this.worker, next);
      }
    });

    this.worker = w;
    return w;
  }

  private dispatch(worker: WorkerLike, job: PendingJob): void {
    this.inFlight = job;
    worker.postMessage({ id: job.id, input: job.input });
  }
}

function defaultCreateWorker(): WorkerLike | null {
  if (typeof Worker === 'undefined') return null;
  return new Worker(new URL('./optimize.worker.ts', import.meta.url), { type: 'module' });
}
