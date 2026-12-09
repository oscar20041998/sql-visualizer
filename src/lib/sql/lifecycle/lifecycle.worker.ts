import type { LifecycleAnalysisRequest, LifecycleAnalysisResult } from './types';
import { buildLifecycle } from './builder';
import { parseLifecycleQuery } from './parser';
import type { LifecycleWorkerRequest, LifecycleWorkerResponse } from './workerClient';

export interface LifecycleWorkerScope {
  onmessage: ((event: MessageEvent<LifecycleWorkerRequest>) => void) | null;
  postMessage(message: LifecycleWorkerResponse): void;
}

export async function analyzeLifecycleRequest(
  request: LifecycleAnalysisRequest
): Promise<LifecycleAnalysisResult> {
  const parsed = await parseLifecycleQuery(request.sql, request.dialect);
  if (parsed.status !== 'parsed') {
    return {
      status: 'error',
      requestId: request.requestId,
      diagnostics: parsed.diagnostics,
    };
  }
  const model = buildLifecycle(parsed.query);
  if (model.status === 'error') {
    return {
      status: 'error',
      requestId: request.requestId,
      diagnostics: model.warnings.map((warning) => ({ ...warning, severity: 'error' })),
    };
  }
  return {
    status: model.status,
    requestId: request.requestId,
    model,
  };
}

export function attachLifecycleWorker(scope: LifecycleWorkerScope): void {
  scope.onmessage = (event) => {
    const request = event.data.request;
    void analyzeLifecycleRequest(request).then((result) => {
      scope.postMessage({
        type: 'result',
        requestId: request.requestId,
        result,
      });
    });
  };
}

declare const self: LifecycleWorkerScope;

if (typeof self !== 'undefined') {
  attachLifecycleWorker(self);
}
