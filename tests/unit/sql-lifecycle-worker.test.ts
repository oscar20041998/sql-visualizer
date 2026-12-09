import { describe, expect, it, vi } from 'vitest';
import {
  createLifecycleWorkerClient,
  type LifecycleWorkerPort,
  type LifecycleWorkerRequest,
  type LifecycleWorkerResponse,
} from '@/lib/sql/lifecycle/workerClient';
import {
  attachLifecycleWorker,
  type LifecycleWorkerScope,
} from '@/lib/sql/lifecycle/lifecycle.worker';
import type {
  LifecycleAnalysisRequest,
  LifecycleAnalysisResult,
  LifecycleDialect,
  LifecycleModel,
} from '@/lib/sql/lifecycle/types';

function makeWorker(): LifecycleWorkerPort & {
  postMessage: ReturnType<typeof vi.fn>;
  terminate: ReturnType<typeof vi.fn>;
} {
  return {
    postMessage: vi.fn((_: LifecycleWorkerRequest) => {}),
    terminate: vi.fn(),
    onmessage: null,
    onerror: null,
  };
}

function completeResponse(
  requestId: number,
  dialect: LifecycleDialect
): LifecycleAnalysisResult {
  const model: LifecycleModel = {
    id: `lifecycle-${requestId}`,
    dialect,
    mode: 'logical-simulation',
    status: 'complete',
    stages: [],
    warnings: [],
    nestedLifecycles: [],
  };
  return { status: 'complete', requestId, model };
}

describe('lifecycle worker client', () => {
  it('connects worker messages to offline parser and builder analysis', async () => {
    const scope: LifecycleWorkerScope & { postMessage: ReturnType<typeof vi.fn> } = {
      onmessage: null,
      postMessage: vi.fn(),
    };
    attachLifecycleWorker(scope);
    const request: LifecycleAnalysisRequest = {
      requestId: 31,
      sql: 'SELECT id FROM users WHERE active = 1',
      dialect: 'mysql',
      nestingLimit: 50,
    };

    scope.onmessage?.({
      data: { type: 'analyze', request },
    } as MessageEvent<LifecycleWorkerRequest>);
    await vi.waitFor(() => expect(scope.postMessage).toHaveBeenCalledOnce());

    expect(scope.postMessage).toHaveBeenCalledWith({
      type: 'result',
      requestId: request.requestId,
      result: expect.objectContaining({
        status: 'complete',
        requestId: request.requestId,
        model: expect.objectContaining({
          stages: expect.arrayContaining([
            expect.objectContaining({ operation: 'query-initialization' }),
            expect.objectContaining({ operation: 'from' }),
            expect.objectContaining({ operation: 'filter' }),
            expect.objectContaining({ operation: 'final-result' }),
          ]),
        }),
      }),
    });
  });

  it('sends an analysis request and resolves the matching response', async () => {
    const worker = makeWorker();
    const client = createLifecycleWorkerClient(() => worker);
    const request: LifecycleAnalysisRequest = {
      requestId: 7,
      sql: 'SELECT id FROM users',
      dialect: 'mysql',
      nestingLimit: 50,
    };

    const result = client.analyze(request);
    const settled = result.then(
      (value) => ({ value }),
      (error: unknown) => ({ error })
    );
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'analyze', request });

    const response: LifecycleWorkerResponse = {
      type: 'result',
      requestId: request.requestId,
      result: { status: 'cancelled', requestId: request.requestId },
    };
    worker.onmessage?.({ data: response } as MessageEvent<LifecycleWorkerResponse>);
    await expect(settled).resolves.toEqual({ value: response.result });
  });

  it('surfaces worker construction failures without a main-thread fallback', async () => {
    const client = createLifecycleWorkerClient(() => {
      throw new Error('Worker construction failed.');
    });

    await expect(
      client.analyze({
        requestId: 8,
        sql: 'SELECT id FROM users',
        dialect: 'mysql',
        nestingLimit: 50,
      })
    ).rejects.toMatchObject({
      name: 'LifecycleWorkerUnavailableError',
      message: 'Worker construction failed.',
    });
  });

  it('surfaces worker runtime errors and terminates the broken worker', async () => {
    const worker = makeWorker();
    const client = createLifecycleWorkerClient(() => worker);
    const request = client.analyze({
      requestId: 25,
      sql: 'SELECT id FROM users',
      dialect: 'mysql',
      nestingLimit: 50,
    });
    const settled = request.then(
      (value) => ({ value }),
      (error: unknown) => ({ error })
    );
    const onError = worker.onerror;
    if (onError) {
      onError(new ErrorEvent('error', { message: 'Worker script failed.' }));
    } else {
      client.cancel();
    }

    expect(onError).toBeTypeOf('function');
    expect(worker.terminate).toHaveBeenCalledOnce();
    await expect(settled).resolves.toMatchObject({
      error: { name: 'LifecycleWorkerUnavailableError' },
    });
  });

  it('cancels pending work by terminating the worker and rejects the request', async () => {
    const worker = makeWorker();
    const client = createLifecycleWorkerClient(() => worker);
    const request = client.analyze({
      requestId: 9,
      sql: 'SELECT id FROM users',
      dialect: 'mysql',
      nestingLimit: 50,
    });
    const settled = request.then(
      (value) => ({ value }),
      (error: unknown) => ({ error })
    );

    client.cancel();

    expect(worker.terminate).toHaveBeenCalledOnce();
    await expect(settled).resolves.toMatchObject({
      error: { name: 'LifecycleAnalysisCancelledError' },
    });
  });

  it('ignores a stale worker response after cancellation and replacement', async () => {
    const firstWorker = makeWorker();
    const secondWorker = makeWorker();
    const workers = [firstWorker, secondWorker];
    const client = createLifecycleWorkerClient(() => workers.shift()!);
    const request: LifecycleAnalysisRequest = {
      requestId: 10,
      sql: 'SELECT id FROM users',
      dialect: 'mysql',
      nestingLimit: 50,
    };

    const first = client.analyze(request);
    const firstSettled = first.catch((error: unknown) => error);
    const staleHandler = firstWorker.onmessage;
    client.cancel();
    await expect(firstSettled).resolves.toMatchObject({
      name: 'LifecycleAnalysisCancelledError',
    });

    let replacedResponse = false;
    const second = client.analyze(request).then((result) => {
      replacedResponse = true;
      return result;
    });
    const staleResponse: LifecycleWorkerResponse = {
      type: 'result',
      requestId: request.requestId,
      result: { status: 'cancelled', requestId: request.requestId },
    };
    staleHandler?.({ data: staleResponse } as MessageEvent<LifecycleWorkerResponse>);
    await Promise.resolve();
    expect(replacedResponse).toBe(false);

    secondWorker.onmessage?.({ data: staleResponse } as MessageEvent<LifecycleWorkerResponse>);
    await expect(second).resolves.toEqual(staleResponse.result);
  });

  it('reuses a cached result for identical query, dialect, and options', async () => {
    const worker = makeWorker();
    const client = createLifecycleWorkerClient(() => worker);
    const request: LifecycleAnalysisRequest = {
      requestId: 11,
      sql: 'SELECT id FROM users',
      dialect: 'mysql',
      nestingLimit: 50,
    };

    const first = client.analyze(request);
    const result = completeResponse(request.requestId, request.dialect);
    worker.onmessage?.({
      data: { type: 'result', requestId: request.requestId, result },
    } as MessageEvent<LifecycleWorkerResponse>);
    await expect(first).resolves.toEqual(result);

    const cached = client.analyze({ ...request, requestId: 12 });
    if (worker.postMessage.mock.calls.length > 1) {
      worker.onmessage?.({
        data: {
          type: 'result',
          requestId: 12,
          result: completeResponse(12, request.dialect),
        },
      } as MessageEvent<LifecycleWorkerResponse>);
    }
    expect(worker.postMessage).toHaveBeenCalledOnce();
    await expect(cached).resolves.toMatchObject({ status: 'complete', requestId: 12 });
  });

  it('uses SQL, dialect, and nesting options in the cache key and clears entries on session change', async () => {
    const worker = makeWorker();
    const client = createLifecycleWorkerClient(() => worker);
    const base: LifecycleAnalysisRequest = {
      requestId: 20,
      sql: 'SELECT id FROM users',
      dialect: 'mysql',
      nestingLimit: 50,
    };
    const variations: LifecycleAnalysisRequest[] = [
      base,
      { ...base, requestId: 21, dialect: 'postgresql' },
      { ...base, requestId: 22, nestingLimit: 10 },
      { ...base, requestId: 23, sql: 'SELECT name FROM users' },
    ];

    for (const request of variations) {
      const result = client.analyze(request);
      worker.onmessage?.({
        data: {
          type: 'result',
          requestId: request.requestId,
          result: completeResponse(request.requestId, request.dialect),
        },
      } as MessageEvent<LifecycleWorkerResponse>);
      await expect(result).resolves.toMatchObject({ requestId: request.requestId });
    }

    client.setSession('session-a');
    const afterSessionChange = client.analyze({ ...base, requestId: 24 });
    expect(worker.postMessage).toHaveBeenCalledTimes(5);
    worker.onmessage?.({
      data: {
        type: 'result',
        requestId: 24,
        result: completeResponse(24, base.dialect),
      },
    } as MessageEvent<LifecycleWorkerResponse>);
    await expect(afterSessionChange).resolves.toMatchObject({ requestId: 24 });
  });
});
