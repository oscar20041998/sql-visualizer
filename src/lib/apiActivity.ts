type Activity = { pending: number; failed: boolean };

let activity: Activity = { pending: 0, failed: false };
const listeners = new Set<() => void>();

function update(next: Activity) {
  activity = next;
  listeners.forEach((listener) => listener());
}

export function subscribeApiActivity(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getApiActivity(): Activity {
  return activity;
}

const serverActivity: Activity = { pending: 0, failed: false };
export function getServerApiActivity(): Activity {
  return serverActivity;
}

export function dismissApiError() {
  if (activity.pending === 0 && activity.failed) update({ ...activity, failed: false });
}

function isCancellation(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
  );
}

/**
 * Tracks application-owned browser requests through body consumption, including streams.
 * The server uses native fetch unchanged.
 */
export async function trackedFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
  options?: { discardBody?: boolean; reportFailure?: boolean | (() => boolean) }
): Promise<Response> {
  if (typeof window === 'undefined') return fetch(input, init);
  update({ ...activity, pending: activity.pending + 1 });
  let finished = false;
  const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
  const onAbort = () => {
    const reason = signal?.reason;
    const timedOut =
      typeof reason === 'object' &&
      reason !== null &&
      'name' in reason &&
      reason.name === 'TimeoutError';
    finish(timedOut);
  };
  const finish = (failed = false) => {
    if (finished) return;
    finished = true;
    signal?.removeEventListener('abort', onAbort);
    const reportFailure =
      typeof options?.reportFailure === 'function'
        ? options.reportFailure()
        : options?.reportFailure !== false;
    update({
      pending: activity.pending - 1,
      failed: activity.failed || (failed && reportFailure),
    });
  };
  signal?.addEventListener('abort', onAbort, { once: true });
  if (signal?.aborted) onAbort();
  try {
    const response = await fetch(input, init);
    if (finished) return response;
    if (!response.ok) {
      finish(true);
      return response;
    }
    if (!response.body) {
      finish();
      return response;
    }
    if (options?.discardBody) {
      const reader = response.body.getReader();
      try {
        while (!(await reader.read()).done) {
          // Drain bodies that callers deliberately do not consume.
        }
        finish();
      } finally {
        reader.releaseLock();
      }
      return response;
    }
    const reader = response.body.getReader();
    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const result = await reader.read();
          if (result.done) {
            finish();
            controller.close();
            reader.releaseLock();
          } else {
            controller.enqueue(result.value);
          }
        } catch (error) {
          finish(!isCancellation(error));
          controller.error(error);
          reader.releaseLock();
        }
      },
      async cancel(reason) {
        try {
          await reader.cancel(reason);
        } finally {
          finish();
          reader.releaseLock();
        }
      },
    });
    const trackedResponse = new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
    Object.defineProperties(trackedResponse, {
      url: { value: response.url },
      redirected: { value: response.redirected },
      type: { value: response.type },
    });
    return trackedResponse;
  } catch (error) {
    finish(!isCancellation(error));
    throw error;
  }
}
