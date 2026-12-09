import { describe, expect, it } from 'vitest';
import { createLifecycleModel } from '@/lib/sql/lifecycle/types';

describe('createLifecycleModel identity', () => {
  it('produces the same semantic identity for identical query context and a different identity for changed SQL', () => {
    const first = createLifecycleModel({
      sql: 'SELECT id FROM users',
      dialect: 'postgresql',
      stages: [{ operation: 'projection' }],
    });
    const equivalent = createLifecycleModel({
      sql: 'SELECT id FROM users',
      dialect: 'postgresql',
      stages: [{ operation: 'projection' }],
    });
    const changed = createLifecycleModel({
      sql: 'SELECT name FROM users',
      dialect: 'postgresql',
      stages: [{ operation: 'projection' }],
    });

    expect(first.id).toBeTruthy();
    expect(equivalent.id).toBe(first.id);
    expect(changed.id).not.toBe(first.id);
  });

  it('assigns distinct stable IDs to repeated operation types in one lifecycle', () => {
    const input = {
      sql: 'SELECT * FROM users JOIN users archived ON archived.id = users.id',
      dialect: 'postgresql' as const,
      stages: [{ operation: 'join' }, { operation: 'join' }],
    };

    const first = createLifecycleModel(input);
    const repeated = createLifecycleModel(input);

    expect(first.stages[0].id).not.toBe(first.stages[1].id);
    expect(repeated.stages.map((stage) => stage.id)).toEqual(
      first.stages.map((stage) => stage.id)
    );
  });

  it('does not expose stages when analysis has an error', () => {
    const model = createLifecycleModel({
      sql: 'SELECT FROM users',
      dialect: 'mysql',
      status: 'error',
      stages: [{ operation: 'projection' }],
      warnings: [{ code: 'invalid-sql', message: 'The SELECT statement is invalid.' }],
    });

    expect(model.status).toBe('error');
    expect(model.stages).toEqual([]);
    expect(model.warnings).toHaveLength(1);
  });

  it('keeps unsupported schema metadata unknown and rejects invalid source spans', () => {
    const model = createLifecycleModel({
      sql: 'SELECT id FROM users',
      dialect: 'mysql',
      stages: [
        { operation: 'projection', sourceSpan: { start: 17, end: 8 } },
        { operation: 'join', sourceSpan: null, sourceObjects: null },
      ],
    });

    expect(model.stages[0].sourceSpan).toBeNull();
    expect(model.stages[0].outputSchema).toBeNull();
    expect(model.stages[1].sourceSpan).toBeNull();
    expect(model.stages[1].sourceObjects).toBeNull();
  });

  it('marks a model partial when it contains a limitation warning', () => {
    const model = createLifecycleModel({
      sql: 'SELECT * FROM users',
      dialect: 'mysql',
      stages: [{ operation: 'projection' }],
      warnings: [{ code: 'unknown-schema', message: 'Output schema is unavailable.' }],
    });

    expect(model.status).toBe('partial');
    expect(model.stages).toHaveLength(1);
    expect(model.warnings[0].code).toBe('unknown-schema');
  });
});
