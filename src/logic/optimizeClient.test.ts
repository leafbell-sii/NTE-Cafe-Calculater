import { describe, expect, it, vi } from 'vitest';
import { OptimizeWorkerClient, type WorkerLike } from './optimizeClient';
import type { OptimizeInput, OptimizeOutput } from './optimize';
import type { OptimizeWorkerRequest, OptimizeWorkerResponse } from './optimize.worker';
import { loadGameData } from '../data/load';
import { NONE_TREND } from './trends';

class MockWorker implements WorkerLike {
  posted: OptimizeWorkerRequest[] = [];
  terminated = false;
  private messageListeners: Array<(ev: MessageEvent<OptimizeWorkerResponse>) => void> = [];
  private errorListeners: Array<(ev: ErrorEvent) => void> = [];

  postMessage(message: OptimizeWorkerRequest): void {
    this.posted.push(message);
  }

  addEventListener(type: 'message', listener: (ev: MessageEvent<OptimizeWorkerResponse>) => void): void;
  addEventListener(type: 'error', listener: (ev: ErrorEvent) => void): void;
  addEventListener(type: 'message' | 'error', listener: unknown): void {
    if (type === 'message') this.messageListeners.push(listener as (ev: MessageEvent<OptimizeWorkerResponse>) => void);
    else this.errorListeners.push(listener as (ev: ErrorEvent) => void);
  }

  emitMessage(data: OptimizeWorkerResponse): void {
    const ev = { data } as MessageEvent<OptimizeWorkerResponse>;
    for (const l of this.messageListeners) l(ev);
  }

  emitError(message: string): void {
    const ev = { message } as ErrorEvent;
    for (const l of this.errorListeners) l(ev);
  }

  terminate(): void {
    this.terminated = true;
  }
}

function sampleInput(popularity = 0): OptimizeInput {
  const loaded = loadGameData();
  if (!loaded.ok) throw new Error('게임 데이터 로드 실패');
  return {
    foods: loaded.data.foods,
    ingredients: loaded.data.ingredients,
    sortBy: 'net',
    owned: loaded.data.characters.slice(0, 3).map((c) => ({ character: c, level: 5 })),
    trend: NONE_TREND,
    popularity,
    maneki: false,
    constants: loaded.data.constants,
    k: 3,
  };
}

function fakeOutput(score: number): OptimizeOutput {
  return {
    groups: [
      {
        rank: 1,
        score,
        menu: [],
        menuIdx: [0, 1, 2, 3, 4],
        staff: [],
        alternatives: [],
      },
    ],
    stats: {
      elapsedMs: 1,
      ownedCount: 3,
      foodCount: 5,
      k: 3,
      evaluatedMenus: 1,
      totalMenus: 1,
      evaluatedCombos: 1,
    },
  };
}

describe('OptimizeWorkerClient', () => {
  it('단일 요청을 Worker에 전달하고 응답을 돌려준다', () => {
    const mock = new MockWorker();
    const client = new OptimizeWorkerClient(() => mock);
    const onResult = vi.fn();

    client.run(sampleInput(0), onResult);
    expect(mock.posted).toHaveLength(1);
    const req = mock.posted[0];

    const out = fakeOutput(100);
    mock.emitMessage({ id: req.id, ok: true, output: out });
    expect(onResult).toHaveBeenCalledTimes(1);
    expect(onResult).toHaveBeenCalledWith(out);
  });

  it('계산 중 연속 요청이 오면 중간 요청을 버리고 최신 요청만 이어서 실행한다', () => {
    const mock = new MockWorker();
    const client = new OptimizeWorkerClient(() => mock);
    const r1 = vi.fn();
    const r2 = vi.fn();
    const r3 = vi.fn();

    client.run(sampleInput(0.1), r1);
    client.run(sampleInput(0.2), r2);
    client.run(sampleInput(0.3), r3);

    // 1번만 Worker로 전달됨
    expect(mock.posted).toHaveLength(1);
    const firstId = mock.posted[0].id;

    // 1번 완료: 이미 더 최신 요청(3번)이 있으므로 r1은 무시되고, 2번은 건너뛴 채 3번이 즉시 전송됨
    mock.emitMessage({ id: firstId, ok: true, output: fakeOutput(100) });
    expect(r1).not.toHaveBeenCalled();
    expect(mock.posted).toHaveLength(2);
    expect(mock.posted[1].input.popularity).toBe(0.3);

    // 3번 완료: r3만 호출됨
    const thirdId = mock.posted[1].id;
    const out3 = fakeOutput(300);
    mock.emitMessage({ id: thirdId, ok: true, output: out3 });
    expect(r2).not.toHaveBeenCalled();
    expect(r3).toHaveBeenCalledTimes(1);
    expect(r3).toHaveBeenCalledWith(out3);
  });

  it('dispose 이후에는 Worker를 종료하고 뒤늦은 응답을 무시한다', () => {
    const mock = new MockWorker();
    const client = new OptimizeWorkerClient(() => mock);
    const onResult = vi.fn();

    client.run(sampleInput(0), onResult);
    const id = mock.posted[0].id;
    client.dispose();

    expect(mock.terminated).toBe(true);
    mock.emitMessage({ id, ok: true, output: fakeOutput(100) });
    expect(onResult).not.toHaveBeenCalled();
  });

  it('Worker가 없는 환경에서는 동기 계산으로 폴백한다', () => {
    const client = new OptimizeWorkerClient(() => null);
    const onResult = vi.fn();

    client.run(sampleInput(0), onResult);
    expect(onResult).toHaveBeenCalledTimes(1);
    const out = onResult.mock.calls[0][0] as OptimizeOutput;
    expect(out.groups.length).toBeGreaterThan(0);
  });
});
