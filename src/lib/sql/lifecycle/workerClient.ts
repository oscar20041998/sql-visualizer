import type { LifecycleAnalysisRequest, LifecycleAnalysisResult } from './types';

export interface LifecycleWorkerRequest {
  type: 'analyze';
  request: LifecycleAnalysisRequest;
}

export interface LifecycleWorkerResponse {
  type: 'result';
  requestId: number;
  result: LifecycleAnalysisResult;
}

export interface LifecycleWorkerPort {
  postMessage(message: LifecycleWorkerRequest): void;
  terminate(): void;
  onmessage: ((event: MessageEvent<LifecycleWorkerResponse>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
}

export interface LifecycleWorkerClient {
  analyze(request: LifecycleAnalysisRequest): Promise<LifecycleAnalysisResult>;
  cancel(): void;
  setSession(sessionId: string): void;
  dispose(): void;
}

export class LifecycleWorkerUnavailableError extends Error {
  constructor(message = 'Lifecycle analysis worker is unavailable.') {
    super(message);
    this.name = 'LifecycleWorkerUnavailableError';
  }
}

export class LifecycleAnalysisCancelledError extends Error {
  constructor() {
    super('Lifecycle analysis was cancelled.');
    this.name = 'LifecycleAnalysisCancelledError';
  }
}

export class LifecycleWorkerResponseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LifecycleWorkerResponseError';
  }
}

export function createLifecycleWorkerClient(
  createWorker: () => LifecycleWorkerPort
): LifecycleWorkerClient {
  let worker: LifecycleWorkerPort | null = null;
  let generation = 0;
  let disposed = false;
  let sessionId: string | null = null;
  const pending = new Map<
    number,
    {
      generation: number;
      cacheKey: string;
      resolve: (result: LifecycleAnalysisResult) => void;
      reject: (error: Error) => void;
    }
  >();
  const cache = new Map<string, LifecycleAnalysisResult>();
  const cacheLimit = 20;
  const parserVersion = '0.64.0';
  const modelVersion = '1';

  const makeCacheKey = (request: LifecycleAnalysisRequest): string =>
    JSON.stringify([
      request.sql,
      request.dialect,
      request.nestingLimit,
      parserVersion,
      modelVersion,
    ]);

  const terminateWorker = (reason: Error): void => {
    generation += 1;
    const activeWorker = worker;
    worker = null;
    if (activeWorker) {
      activeWorker.onmessage = null;
      activeWorker.onerror = null;
      activeWorker.terminate();
    }
    for (const [requestId, analysis] of pending) {
      pending.delete(requestId);
      analysis.reject(reason);
    }
  };

  return {
    analyze: (request) => {
      if (disposed) {
        return Promise.reject(
          new LifecycleWorkerUnavailableError('Lifecycle analysis client is disposed.')
        );
      }
      const key = makeCacheKey(request);
      const cached = cache.get(key);
      if (cached) {
        cache.delete(key);
        cache.set(key, cached);
        return Promise.resolve({ ...cached, requestId: request.requestId });
      }
      return new Promise<LifecycleAnalysisResult>((resolve, reject) => {
        if (!worker) {
          try {
            worker = createWorker();
          } catch (error) {
            reject(
              new LifecycleWorkerUnavailableError(
                error instanceof Error ? error.message : String(error)
              )
            );
            return;
          }
          const workerGeneration = ++generation;
          worker.onmessage = (event) => {
            const response = event.data;
            if (workerGeneration !== generation) return;
            const analysis = pending.get(response.requestId);
            if (!analysis || analysis.generation !== workerGeneration) return;
            pending.delete(response.requestId);
            if (response.result.requestId !== response.requestId) {
              analysis.reject(
                new LifecycleWorkerResponseError('Worker response request ID mismatch.')
              );
              return;
            }
            if (response.result.status === 'complete' || response.result.status === 'partial') {
              cache.set(analysis.cacheKey, response.result);
              if (cache.size > cacheLimit) {
                const oldestKey = cache.keys().next().value;
                if (oldestKey !== undefined) cache.delete(oldestKey);
              }
            }
            analysis.resolve(response.result);
          };
          worker.onerror = (event) => {
            if (workerGeneration !== generation) return;
            terminateWorker(
              new LifecycleWorkerUnavailableError(
                event.message || 'Lifecycle analysis worker failed.'
              )
            );
          };
        }

        pending.set(request.requestId, {
          generation,
          cacheKey: key,
          resolve,
          reject,
        });
        try {
          worker.postMessage({ type: 'analyze', request });
        } catch (error) {
          pending.delete(request.requestId);
          reject(
            error instanceof Error ? error : new LifecycleWorkerUnavailableError(String(error))
          );
        }
      });
    },
    cancel: () => terminateWorker(new LifecycleAnalysisCancelledError()),
    setSession: (nextSessionId) => {
      if (sessionId === nextSessionId) return;
      sessionId = nextSessionId;
      cache.clear();
      if (pending.size) terminateWorker(new LifecycleAnalysisCancelledError());
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      terminateWorker(new LifecycleAnalysisCancelledError());
    },
  };
}

export function createBrowserLifecycleWorkerClient(): LifecycleWorkerClient {
  return createLifecycleWorkerClient(
    () =>
      new Worker(new URL('./lifecycle.worker.ts', import.meta.url), {
        type: 'module',
      })
  );
}
