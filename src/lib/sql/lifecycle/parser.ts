import type { LifecycleDialect } from './types';
import { Parser as NodeSqlParser } from 'node-sql-parser';

const NODE_SQL_DATABASES = {
  mysql: 'MySQL',
  postgresql: 'Postgresql',
  sqlserver: 'TransactSQL',
} as const;

export interface LifecycleParserDiagnostic {
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export interface ParsedLifecycleQuery {
  dialect: LifecycleDialect;
  sql: string;
  ast: unknown;
  sourceLocationKind: 'token-offset' | 'line-column' | 'unavailable';
}

export type LifecycleParseResult =
  | { status: 'parsed'; query: ParsedLifecycleQuery; diagnostics: LifecycleParserDiagnostic[] }
  | {
      status: 'error' | 'unsupported';
      dialect: LifecycleDialect;
      diagnostics: LifecycleParserDiagnostic[];
    };

export async function parseLifecycleQuery(
  sql: string,
  dialect: LifecycleDialect
): Promise<LifecycleParseResult> {
  try {
    let ast: unknown;
    let sourceLocationKind: ParsedLifecycleQuery['sourceLocationKind'] = 'unavailable';
    if (dialect === 'oracle') {
      if (typeof Reflect.get(globalThis, 'window') === 'undefined') {
        if (!Reflect.set(globalThis, 'window', globalThis)) {
          throw new Error('Oracle parser initialization is unavailable in this worker.');
        }
      }
      const oracleParser = await import('@guanmingchiu/sqlparser-ts');
      const { init: initializeOracleParser, parse: parseOracle } = oracleParser;
      await initializeOracleParser();
      const statements = parseOracle(sql, 'oracle');
      ast = statements[0];
      sourceLocationKind = 'line-column';
    } else {
      const parsed = new NodeSqlParser().astify(sql, {
        database: NODE_SQL_DATABASES[dialect],
        parseOptions: { includeLocations: true },
      });
      ast = Array.isArray(parsed) ? parsed[0] : parsed;
      sourceLocationKind = hasTokenOffsets(ast) ? 'token-offset' : 'unavailable';
    }

    if (!isSelectAst(ast, dialect)) {
      return {
        status: 'unsupported',
        dialect,
        diagnostics: [
          {
            severity: 'error',
            code: 'lifecycle-select-required',
            message: 'Only SELECT queries are supported by lifecycle analysis.',
          },
        ],
      };
    }

    return {
      status: 'parsed',
      query: { dialect, sql, ast, sourceLocationKind },
      diagnostics: [],
    };
  } catch (error) {
    return {
      status: 'error',
      dialect,
      diagnostics: [
        {
          severity: 'error',
          code: 'lifecycle-sql-parse-error',
          message: error instanceof Error ? error.message : 'SQL parsing failed.',
        },
      ],
    };
  }
}

function isSelectAst(value: unknown, dialect: LifecycleDialect): boolean {
  if (!value || typeof value !== 'object') return false;
  const root = value as Record<string, unknown>;
  return dialect === 'oracle' ? 'Query' in root : root.type === 'select';
}

function hasTokenOffsets(value: unknown, visited = new WeakSet<object>()): boolean {
  if (Array.isArray(value)) return value.some((item) => hasTokenOffsets(item, visited));
  if (!value || typeof value !== 'object' || visited.has(value)) return false;
  visited.add(value);
  const node = value as Record<string, unknown>;
  const location = node.loc;
  if (location && typeof location === 'object') {
    const loc = location as Record<string, unknown>;
    const start =
      loc.start && typeof loc.start === 'object' ? (loc.start as Record<string, unknown>) : null;
    if (typeof start?.offset === 'number') return true;
  }
  return Object.values(node).some((item) => hasTokenOffsets(item, visited));
}
