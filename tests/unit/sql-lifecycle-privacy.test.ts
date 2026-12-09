import { afterEach, describe, expect, it, vi } from 'vitest';
import * as aiService from '@/lib/ai/aiService';
import { analyzeLifecycleRequest } from '@/lib/sql/lifecycle/lifecycle.worker';

describe('lifecycle analysis privacy boundary', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not execute SQL, access a database, call AI, or send a network request', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const aiSpies = [
      vi.spyOn(aiService, 'generateWithAI'),
      vi.spyOn(aiService, 'streamWithAI'),
      vi.spyOn(aiService, 'explainSqlStructured'),
      vi.spyOn(aiService, 'analyzeSqlSemantics'),
    ];

    const result = await analyzeLifecycleRequest({
      requestId: 1,
      sql: 'SELECT id FROM users WHERE active = 1',
      dialect: 'mysql',
      nestingLimit: 50,
    });

    expect(result.status).toBe('complete');
    if (result.status === 'complete') {
      expect(result.model.stages.map((stage) => stage.operation)).toEqual([
        'query-initialization',
        'from',
        'filter',
        'projection',
        'final-result',
      ]);
    }
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(aiSpies.every((spy) => spy.mock.calls.length === 0)).toBe(true);
  });
});
