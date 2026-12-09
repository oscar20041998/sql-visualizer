import { describe, expect, it } from 'vitest';
import { dialectQueryFixtures } from '../fixtures/sql-lifecycle/dialects';
import { parseLifecycleQuery } from '@/lib/sql/lifecycle/parser';
import type { LifecycleDialect } from '@/lib/sql/lifecycle/types';

describe('parseLifecycleQuery', () => {
  it('returns an AST for a supported MySQL SELECT without using text-based clause extraction', async () => {
    const fixture = dialectQueryFixtures.mysql[0];
    const result = await parseLifecycleQuery(fixture.sql, 'mysql');

    expect(result.status).toBe('parsed');
    if (result.status !== 'parsed') return;
    expect(result.query.dialect).toBe('mysql');
    expect(result.query.sql).toBe(fixture.sql);
    expect(result.query.ast).toBeTruthy();
    expect(result.query.sourceLocationKind).toBe('token-offset');
  });

  for (const dialect of ['mysql', 'postgresql', 'sqlserver', 'oracle'] as LifecycleDialect[]) {
    it(`parses supported ${dialect} fixture queries and rejects malformed SQL explicitly`, async () => {
      for (const fixture of dialectQueryFixtures[dialect]) {
        const result = await parseLifecycleQuery(fixture.sql, dialect);
        if (fixture.expectedParse === 'supported') {
          expect(result.status, fixture.id).toBe('parsed');
        } else {
          expect(['error', 'unsupported'], fixture.id).toContain(result.status);
          if (result.status !== 'parsed') expect(result.diagnostics.length).toBeGreaterThan(0);
        }
      }
    });
  }

  it('reports non-SELECT syntax as unsupported rather than parsed', async () => {
    const result = await parseLifecycleQuery('CREATE TABLE users (id INT)', 'mysql');
    expect(result.status).toBe('unsupported');
    if (result.status === 'unsupported') {
      expect(result.diagnostics[0]?.code).toBe('lifecycle-select-required');
    }
  });
});
