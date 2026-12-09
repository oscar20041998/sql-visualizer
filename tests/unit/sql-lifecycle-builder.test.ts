import { describe, expect, it } from 'vitest';
import { buildLifecycle } from '@/lib/sql/lifecycle/builder';
import { parseLifecycleQuery } from '@/lib/sql/lifecycle/parser';
import type { LifecycleDialect } from '@/lib/sql/lifecycle/types';
import { dialectQueryFixtures } from '../fixtures/sql-lifecycle/dialects';

async function build(sql: string) {
  const parsed = await parseLifecycleQuery(sql, 'mysql');
  if (parsed.status !== 'parsed') throw new Error('Test SQL must parse.');
  return buildLifecycle(parsed.query);
}

describe('buildLifecycle', () => {
  it('fills clause conditions, tables in scope and source ranges from the SQL text', async () => {
    const sql = [
      "SELECT DISTINCT c.name, 'FROM x' AS note -- WHERE ignored",
      'FROM customers c',
      'JOIN orders o ON o.cid = c.id',
      'WHERE c.active = 1',
      'GROUP BY c.name',
      'HAVING COUNT(*) > 2',
      'ORDER BY c.name',
      'LIMIT 5',
    ].join('\n');
    const model = await build(sql);
    const stage = (operation: string) => model.stages.find((item) => item.operation === operation)!;
    const text = (operation: string) => {
      const span = stage(operation).sourceSpan;
      return span ? sql.slice(span.start, span.end) : null;
    };

    expect(stage('filter').condition).toBe('c.active = 1');
    expect(stage('having').condition).toBe('COUNT(*) > 2');
    expect(stage('group').condition).toBe('c.name');
    expect(stage('sort').condition).toBe('c.name');
    expect(stage('limit').condition).toBe('5');
    expect(text('filter')).toContain('c.active = 1');
    expect(text('group')).toContain('c.name');
    expect(text('sort')).toBe('ORDER BY c.name');
    expect(text('projection')).toBe("c.name, 'FROM x' AS note -- WHERE ignored");
    expect(text('from')).toBe('customers c');
    expect(stage('filter').sourceObjects).toEqual(['customers', 'orders']);
    expect(stage('projection').sourceObjects).toEqual(['customers', 'orders']);
    expect(stage('query-initialization').sourceObjects).toBeNull();
  });

  it('leaves clause details unavailable when the keyword is ambiguous', async () => {
    const model = await build('SELECT id FROM a WHERE x = 1 UNION SELECT id FROM b WHERE y = 2');
    const filter = model.stages.find((item) => item.operation === 'filter');
    expect(filter?.condition ?? null).toBeNull();
  });

  it('creates only present stages in logical query order', async () => {
    const model = await build(
      'SELECT DISTINCT department FROM employees WHERE active = 1 GROUP BY department HAVING COUNT(*) > 2 ORDER BY department LIMIT 5'
    );
    expect(model.stages.map((stage) => stage.operation)).toEqual([
      'query-initialization',
      'from',
      'filter',
      'group',
      'aggregate',
      'having',
      'projection',
      'distinct',
      'sort',
      'limit',
      'final-result',
    ]);
  });

  it('omits absent clauses and represents an aggregate without GROUP BY', async () => {
    const simple = await build('SELECT COUNT(*) AS user_count FROM users');
    expect(simple.stages.map((stage) => stage.operation)).toEqual([
      'query-initialization',
      'from',
      'aggregate',
      'projection',
      'final-result',
    ]);

    const noOptionalStages = await build('SELECT id FROM users');
    expect(noOptionalStages.stages.map((stage) => stage.operation)).toEqual([
      'query-initialization',
      'from',
      'projection',
      'final-result',
    ]);
  });

  it('does not assign a nested query aggregate to the outer query block', async () => {
    const model = await build(
      'SELECT id FROM users WHERE id IN (SELECT COUNT(*) FROM sales)'
    );
    expect(model.stages.some((stage) => stage.operation === 'aggregate')).toBe(false);
    expect(model.status).toBe('partial');
  });

  it('preserves every JOIN as an individual ordered stage', async () => {
    const model = await build(
      'SELECT a.id FROM accounts a JOIN users u ON u.id = a.user_id LEFT JOIN teams t ON t.id = u.team_id'
    );
    const joins = model.stages.filter((stage) => stage.operation.startsWith('join'));
    expect(joins).toHaveLength(2);
    expect(joins.map((stage) => stage.sourceObjects)).toEqual([['users'], ['teams']]);
    expect(joins.map((stage) => stage.condition)).toEqual([
      'u.id = a.user_id',
      't.id = u.team_id',
    ]);
    expect(joins[0]?.dependencies).not.toEqual(joins[1]?.dependencies);
    expect(joins[0]?.dependencies).toContain(model.stages.find((stage) => stage.operation === 'from')?.id);
    expect(joins[1]?.dependencies).toContain(joins[0]?.id);
  });

  it('warns for window and set operations instead of inventing execution stages', async () => {
    const model = await build('SELECT id, ROW_NUMBER() OVER (ORDER BY id) AS n FROM users UNION SELECT id, 1 FROM admins');
    expect(model.status).toBe('partial');
    expect(model.stages.some((stage) => stage.operation === 'window')).toBe(false);
    expect(model.stages.some((stage) => stage.operation === 'set-operation')).toBe(false);
    expect(model.warnings.length).toBeGreaterThan(0);
  });

  it('produces deterministic stage IDs for equivalent analysis input', async () => {
    const sql = 'SELECT id FROM users WHERE active = 1';
    const first = await build(sql);
    const second = await build(sql);
    expect(first.stages.map((stage) => stage.id)).toEqual(second.stages.map((stage) => stage.id));
  });

  it('maps supported Oracle table and JOIN stages using verified ASCII line-column ranges', async () => {
    const parsed = await parseLifecycleQuery('SELECT id FROM users', 'oracle');
    expect(parsed.status).toBe('parsed');
    if (parsed.status !== 'parsed') return;
    const model = buildLifecycle(parsed.query);
    expect(model.status).toBe('partial');
    expect(model.warnings[0]?.code).toBe('lifecycle-oracle-clause-coverage-limited');
    expect(model.stages.map((stage) => stage.operation)).toEqual([
      'query-initialization',
      'from',
      'projection',
      'final-result',
    ]);
    expect(model.stages.find((stage) => stage.operation === 'from')?.sourceObjects).toEqual(['users']);
    const sourceSpan = model.stages.find((stage) => stage.operation === 'from')?.sourceSpan;
    expect(sourceSpan).toEqual({ start: 15, end: 20 });
    expect('SELECT id FROM users'.slice(sourceSpan?.start, sourceSpan?.end)).toBe('users');

    const joinQuery = await parseLifecycleQuery(
      'SELECT a.id FROM accounts a LEFT JOIN users u ON u.id = a.user_id',
      'oracle'
    );
    expect(joinQuery.status).toBe('parsed');
    if (joinQuery.status !== 'parsed') return;
    const joined = buildLifecycle(joinQuery.query);
    expect(joined.stages.find((stage) => stage.operation.startsWith('join'))).toMatchObject({
      operation: 'join:left',
      sourceObjects: ['users'],
      condition: 'u.id = a.user_id',
    });
    const joinSpan = joined.stages.find((stage) => stage.operation.startsWith('join'))?.sourceSpan;
    expect(joinSpan).not.toBeNull();
    expect(
      'SELECT a.id FROM accounts a LEFT JOIN users u ON u.id = a.user_id'
        .slice(joinSpan?.start, joinSpan?.end)
    ).toBe('users');

    const oracleCte = dialectQueryFixtures.oracle[0];
    const cteParsed = await parseLifecycleQuery(oracleCte.sql, 'oracle');
    expect(cteParsed.status).toBe('parsed');
    if (cteParsed.status === 'parsed') {
      const cteModel = buildLifecycle(cteParsed.query);
      expect(cteModel.stages.map((stage) => stage.operation)).toContain('cte');
      expect(cteModel.stages.filter((stage) => stage.operation.startsWith('join'))).toHaveLength(2);
      expect(cteModel.status).toBe('partial');
    }

    const scalar = await parseLifecycleQuery('SELECT UPPER(name) FROM users', 'oracle');
    expect(scalar.status).toBe('parsed');
    if (scalar.status === 'parsed') {
      expect(buildLifecycle(scalar.query).stages.some((stage) => stage.operation === 'aggregate')).toBe(false);
    }
  });

  it('includes CTE processing and avoids inventing a source for an unmodeled subquery source', async () => {
    const cte = await build('WITH active AS (SELECT id FROM users) SELECT id FROM active');
    expect(cte.stages.map((stage) => stage.operation)).toContain('cte');

    const nested = await build('SELECT id FROM (SELECT id FROM users) AS nested_users');
    expect(nested.status).toBe('partial');
    expect(nested.stages.find((stage) => stage.operation === 'from')?.sourceObjects).toBeNull();
    expect(nested.warnings.some((warning) => warning.code === 'lifecycle-source-unsupported')).toBe(true);
  });

  for (const dialect of ['postgresql', 'sqlserver'] as LifecycleDialect[]) {
    it(`builds verified top-level source and projection stages for ${dialect}`, async () => {
      const parsed = await parseLifecycleQuery('SELECT id FROM users', dialect);
      expect(parsed.status).toBe('parsed');
      if (parsed.status !== 'parsed') return;
      const model = buildLifecycle(parsed.query);
      expect(model.stages.map((stage) => stage.operation)).toEqual([
        'query-initialization',
        'from',
        'projection',
        'final-result',
      ]);
    });
  }

  it('models SQL Server TOP as pagination only for SQL Server syntax', async () => {
    const parsed = await parseLifecycleQuery(
      'SELECT TOP (20) id FROM dbo.orders ORDER BY id',
      'sqlserver'
    );
    expect(parsed.status).toBe('parsed');
    if (parsed.status !== 'parsed') return;
    expect(buildLifecycle(parsed.query).stages.map((stage) => stage.operation)).toContain('limit');
  });
});
