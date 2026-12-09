import type { LifecycleStage } from './types';

export function findStageAtOffset(stages: LifecycleStage[], offset: number): LifecycleStage | null {
  if (!Number.isInteger(offset) || offset < 0) return null;
  let match: LifecycleStage | null = null;
  let matchLength = Number.POSITIVE_INFINITY;
  for (const stage of stages) {
    const span = stage.sourceSpan;
    if (!span || offset < span.start || offset >= span.end) continue;
    const length = span.end - span.start;
    if (length < matchLength) {
      match = stage;
      matchLength = length;
    }
  }
  return match;
}
