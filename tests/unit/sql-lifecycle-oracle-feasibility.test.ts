import { createRequire } from 'node:module';

import { describe, expect, it } from 'vitest';
import { Parser as NodeSqlParser } from 'node-sql-parser';
import { init as initializeCandidate, parse as parseWithCandidate } from '@guanmingchiu/sqlparser-ts';
import { dialectQueryFixtures } from '../fixtures/sql-lifecycle/dialects';

interface OracleParserInstance {
  parse(sql: string): unknown;
}

interface OracleParserModule {
  Parser: new () => OracleParserInstance;
}

interface AstLocationCoverage {
  astNodes: number;
  nodesWithLocation: number;
}

const require = createRequire(import.meta.url);
const { Parser: OracleSqlParser } = require('oracle-sql-parser') as OracleParserModule;

const NODE_SQL_DATABASES = {
  mysql: 'MySQL',
  postgresql: 'Postgresql',
  sqlserver: 'TransactSQL',
} as const;
const DIALECTS = ['mysql', 'postgresql', 'sqlserver'] as const;

function getAstLocationCoverage(value: unknown): AstLocationCoverage {
  const visited = new WeakSet<object>();
  const coverage: AstLocationCoverage = { astNodes: 0, nodesWithLocation: 0 };

  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (node === null || typeof node !== 'object' || visited.has(node)) return;
    visited.add(node);

    if (typeof (node as Record<string, unknown>).type === 'string') {
      coverage.astNodes += 1;
      if ((node as Record<string, unknown>).loc !== undefined) {
        coverage.nodesWithLocation += 1;
      }
    }
    Object.values(node).forEach(visit);
  };

  visit(value);
  return coverage;
}

describe('SQL lifecycle parser feasibility', () => {
  it('probes the Oracle candidate against SELECT constructs and source spans', async () => {
    await initializeCandidate();
    const fixtures = dialectQueryFixtures.oracle;
    const results = fixtures.map((fixture) => {
      try {
        const statements = parseWithCandidate(fixture.sql, 'oracle');
        const root = statements[0];
        let nodesWithSpan = 0;
        const nodeTypes: string[] = [];
        const visit = (value: unknown): void => {
          if (Array.isArray(value)) {
            value.forEach(visit);
            return;
          }
          if (value === null || typeof value !== 'object') return;
          const record = value as Record<string, unknown>;
          if ('span' in record) nodesWithSpan += 1;
          if (Object.keys(record).length === 1) nodeTypes.push(Object.keys(record)[0]);
          Object.values(record).forEach(visit);
        };
        visit(root);

        return {
          fixture: fixture.id,
          astRoot: root ? Object.keys(root)[0] : null,
          nodesWithSpan,
          nodeTypes,
          parsed: root !== undefined,
        };
      } catch {
        return {
          fixture: fixture.id,
          astRoot: null,
          nodesWithSpan: 0,
          nodeTypes: [],
          parsed: false,
        };
      }
    });

    console.info(
      'Oracle candidate fixture results:',
      results.map(({ fixture, parsed, nodesWithSpan }) => ({ fixture, parsed, nodesWithSpan }))
    );
    expect(results.every((result) => result.parsed === (fixtures.find(
      (fixture) => fixture.id === result.fixture
    )?.expectedParse === 'supported'))).toBe(true);
    for (const result of results.filter((item) => item.parsed)) {
      expect(result.astRoot).toBe('Query');
      expect(result.nodesWithSpan).toBeGreaterThan(0);
    }
    expect(results.find((item) => item.fixture === 'oracle-cte-nested-joins-pagination')?.nodeTypes)
      .toContain('Join');
    expect(results.find((item) => item.fixture === 'oracle-cte-nested-joins-pagination')?.nodeTypes)
      .toContain('LimitOffset');
    expect(results.find((item) => item.fixture === 'oracle-window')?.nodeTypes)
      .toContain('WindowSpec');
    expect(results.find((item) => item.fixture === 'oracle-set-operation')?.nodeTypes)
      .toContain('SetOperation');
  });

  for (const dialect of DIALECTS) {
    it(`probes AST structure and locations for ${dialect} fixtures`, () => {
      const parser = new NodeSqlParser();
      const results = dialectQueryFixtures[dialect].map((fixture) => {
        try {
          const ast = parser.astify(fixture.sql, {
            database: NODE_SQL_DATABASES[dialect],
            parseOptions: { includeLocations: true },
          });
          const root = Array.isArray(ast) ? ast[0] : ast;
          const rootType =
            root && typeof root === 'object' && 'type' in root ? root.type : null;
          const locationCoverage = getAstLocationCoverage(ast);

          return {
            fixture: fixture.id,
            rootType,
            ...locationCoverage,
            parsed: rootType === 'select',
          };
        } catch {
          return {
            fixture: fixture.id,
            rootType: null,
            astNodes: 0,
            nodesWithLocation: 0,
            parsed: false,
          };
        }
      });

      console.info(`${dialect} parser probe:`, results);
      expect(results).toHaveLength(dialectQueryFixtures[dialect].length);
      expect(results.every((result) => result.parsed === (dialectQueryFixtures[dialect].find(
        (fixture) => fixture.id === result.fixture
      )?.expectedParse === 'supported'))).toBe(true);
    });
  }

  it('confirms installed parsers do not provide an Oracle SELECT AST', () => {
    const nodeParser = new NodeSqlParser();
    const oracleParser = new OracleSqlParser();
    const oracleFixtures = dialectQueryFixtures.oracle.filter(
      (fixture) => fixture.expectedParse === 'supported'
    );

    expect(oracleFixtures.length).toBeGreaterThan(0);
    for (const fixture of oracleFixtures) {
      expect(() => nodeParser.astify(fixture.sql, { database: 'Oracle' })).toThrow();
      expect(() => oracleParser.parse(fixture.sql)).toThrow();
    }
  });
});
