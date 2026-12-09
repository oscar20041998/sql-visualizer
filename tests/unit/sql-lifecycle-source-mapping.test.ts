import { describe, expect, it } from 'vitest';
import { createLifecycleModel } from '@/lib/sql/lifecycle/types';
import { buildLifecycle } from '@/lib/sql/lifecycle/builder';
import { parseLifecycleQuery } from '@/lib/sql/lifecycle/parser';
import { findStageAtOffset } from '@/lib/sql/lifecycle/sourceMapping';

describe('lifecycle source mapping', () => {
  it('keeps parser ranges aligned with original SQL around comments and repeated clause text', async () => {
    const sql = "/* compass 🧭 */ SELECT `note` FROM `users` WHERE note = 'WHERE' AND active = 1 ORDER BY `note` LIMIT 2";
    const parsed = await parseLifecycleQuery(sql, 'mysql');
    expect(parsed.status).toBe('parsed');
    if (parsed.status !== 'parsed') return;

    const model = buildLifecycle(parsed.query);
    const filter = model.stages.find((stage) => stage.operation === 'filter');
    expect(filter?.sourceSpan).not.toBeNull();
    expect(sql.slice(filter?.sourceSpan?.start, filter?.sourceSpan?.end)).toContain("note = 'WHERE'");
    expect(filter?.sourceSpan?.start).toBeGreaterThan(sql.indexOf('WHERE'));
  });

  it('does not create click targets for nested expressions without a verified mapping', async () => {
    const sql = 'SELECT id FROM (SELECT id FROM users WHERE id > 2) nested WHERE id < 8';
    const parsed = await parseLifecycleQuery(sql, 'mysql');
    expect(parsed.status).toBe('parsed');
    if (parsed.status !== 'parsed') return;

    const model = buildLifecycle(parsed.query);
    const from = model.stages.find((stage) => stage.operation === 'from');
    expect(from?.sourceObjects).toBeNull();
    expect(findStageAtOffset(model.stages, sql.indexOf('SELECT id FROM users'))).toBeNull();
  });

  it('uses original UTF-16 offsets with comments, quoted identifiers, and Unicode', () => {
    const sql = '/* café */ SELECT "name" FROM "users" WHERE note = \'WHERE\'';
    const predicateOffset = sql.indexOf('note');
    const model = createLifecycleModel({
      sql,
      dialect: 'postgresql',
      stages: [
        { operation: 'filter', sourceSpan: { start: predicateOffset, end: predicateOffset + 12 } },
      ],
    });

    expect(findStageAtOffset(model.stages, predicateOffset + 2)?.operation).toBe('filter');
  });

  it('chooses the smallest containing range and resolves ties by stage order', () => {
    const sql = 'SELECT id FROM users WHERE active = 1';
    const filterStart = sql.indexOf('WHERE');
    const model = createLifecycleModel({
      sql,
      dialect: 'mysql',
      stages: [
        { operation: 'query', sourceSpan: { start: 0, end: sql.length } },
        { operation: 'filter', sourceSpan: { start: filterStart, end: filterStart + 14 } },
        { operation: 'filter-detail', sourceSpan: { start: filterStart, end: filterStart + 14 } },
      ],
    });

    expect(findStageAtOffset(model.stages, 30)?.operation).toBe('filter');
    expect(findStageAtOffset(model.stages, 2)?.operation).toBe('query');
  });

  it('returns no target for unavailable or out-of-range positions', () => {
    const model = createLifecycleModel({
      sql: 'SELECT * FROM users',
      dialect: 'mysql',
      stages: [
        { operation: 'projection' },
        { operation: 'from', sourceSpan: { start: 14, end: 19 } },
      ],
    });

    expect(findStageAtOffset(model.stages, 0)).toBeNull();
    expect(findStageAtOffset(model.stages, 100)).toBeNull();
  });
});
