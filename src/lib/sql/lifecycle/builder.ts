import type { ParsedLifecycleQuery } from './parser';
import { enrichStages } from './clauseScan';
import {
  createLifecycleModel,
  type LifecycleModel,
  type LifecycleStageInput,
  type LifecycleWarning,
} from './types';

export function buildLifecycle(query: ParsedLifecycleQuery): LifecycleModel {
  if (query.dialect === 'oracle') {
    return buildOracleLifecycle(query);
  }
  const ast = record(query.ast);
  if (!ast) {
    return createLifecycleModel({
      sql: query.sql,
      dialect: query.dialect,
      stages: [],
      status: 'error',
      warnings: [
        {
          code: 'lifecycle-ast-unavailable',
          message: 'The parsed query structure is unavailable.',
        },
      ],
    });
  }

  const stages: LifecycleStageInput[] = [{ operation: 'query-initialization' }];
  const warnings: LifecycleWarning[] = [];
  if (ast.with) stages.push({ operation: 'cte' });
  if (!ast.set_op && countNodes(query.ast, 'select') > 1) {
    warnings.push({
      code: 'lifecycle-nested-query-unavailable',
      message: 'Nested query blocks are not yet represented as navigable child lifecycles.',
    });
  }
  const from = Array.isArray(ast.from) ? ast.from : [];
  for (const [index, raw] of from.entries()) {
    const source = record(raw);
    if (!source) continue;
    const name = identifier(source.table);
    const sources = name ? [name] : null;
    if (index === 0) {
      stages.push({ operation: 'from', sourceObjects: sources, sourceSpan: sourceSpan(source) });
      if (!sources) {
        warnings.push({
          code: 'lifecycle-source-unsupported',
          message: 'A FROM expression could not be represented as a verified source.',
        });
      }
      continue;
    }
    if (typeof source.join === 'string') {
      const joinConditionSpan = sourceSpan(record(source.on));
      stages.push({
        operation: `join:${source.join.toLowerCase()}`,
        sourceObjects: sources,
        sourceSpan: sourceSpan(source),
        condition: joinConditionSpan
          ? query.sql.slice(joinConditionSpan.start, joinConditionSpan.end).trim()
          : null,
      });
    } else {
      warnings.push({
        code: 'lifecycle-source-unsupported',
        message: 'A source expression could not be represented.',
      });
    }
  }
  if (isClausePresent(ast.where)) {
    stages.push({ operation: 'filter', sourceSpan: sourceSpan(record(ast.where)) });
  }
  if (isClausePresent(ast.groupby)) {
    stages.push({ operation: 'group', sourceSpan: sourceSpan(record(ast.groupby)) });
  }
  if (containsNode(ast.columns, 'aggr_func') || containsNode(ast.having, 'aggr_func')) {
    stages.push({ operation: 'aggregate' });
  }
  if (isClausePresent(ast.having)) {
    stages.push({ operation: 'having', sourceSpan: sourceSpan(record(ast.having)) });
  }

  if (containsNode(query.ast, 'window') || ast.window) {
    warnings.push({
      code: 'lifecycle-window-unsupported',
      message: 'Window semantics are not modeled.',
    });
  }
  if (typeof ast.set_op === 'string' || containsNode(query.ast, 'SetOperation')) {
    warnings.push({
      code: 'lifecycle-set-operation-unsupported',
      message: 'Set-operation semantics are not modeled.',
    });
  }
  stages.push({ operation: 'projection' });
  if (isClausePresent(ast.distinct)) stages.push({ operation: 'distinct' });
  if (isClausePresent(ast.orderby)) stages.push({ operation: 'sort' });
  const topPagination = query.dialect === 'sqlserver' && isClausePresent(ast.top);
  if (isClausePresent(ast.limit) || topPagination) {
    stages.push({
      operation: 'limit',
      sourceSpan: sourceSpan(record(topPagination ? ast.top : ast.limit)),
    });
  }
  stages.push({ operation: 'final-result' });

  const model = createLifecycleModel({
    sql: query.sql,
    dialect: query.dialect,
    stages: enrichStages(query.sql, stages),
    warnings,
  });
  return {
    ...model,
    stages: model.stages.map((stage, index) => ({
      ...stage,
      dependencies: index === 0 ? [] : [model.stages[index - 1].id],
    })),
  };
}

function buildOracleLifecycle(query: ParsedLifecycleQuery): LifecycleModel {
  const root = record(query.ast);
  const queryNode = record(root?.Query);
  const body = record(queryNode?.body);
  const select = record(body?.Select);
  if (!select) {
    return createLifecycleModel({
      sql: query.sql,
      dialect: query.dialect,
      stages: [],
      status: 'partial',
      warnings: [
        {
          code: 'lifecycle-oracle-query-shape-unsupported',
          message: 'This Oracle query shape is parsed but not mapped to lifecycle stages.',
        },
      ],
    });
  }

  const stages: LifecycleStageInput[] = [{ operation: 'query-initialization' }];
  const warnings: LifecycleWarning[] = [
    {
      code: 'lifecycle-oracle-clause-coverage-limited',
      message: 'The Oracle parser does not expose all sort, DISTINCT, and pagination details.',
    },
  ];
  if (oracleContainsKey(query.ast, 'WindowSpec')) {
    warnings.push({
      code: 'lifecycle-window-unsupported',
      message: 'Oracle window-function semantics are not modeled.',
    });
  }
  if (queryNode?.with) stages.push({ operation: 'cte' });
  const from = Array.isArray(select.from) ? select.from : [];
  for (const rawSource of from) {
    const source = record(rawSource);
    if (!source) continue;
    const table = oracleTable(source.relation);
    stages.push({
      operation: 'from',
      sourceObjects: table ? [table.name] : null,
      sourceSpan: oracleSpan(table?.ast, query.sql),
    });
    if (!table) {
      warnings.push({
        code: 'lifecycle-source-unsupported',
        message: 'An Oracle FROM expression could not be represented as a verified table.',
      });
    }

    const joins = Array.isArray(source.joins) ? source.joins : [];
    for (const rawJoin of joins) {
      const join = record(rawJoin);
      if (!join) continue;
      const joinedTable = oracleTable(join.relation);
      const joinOperator = record(join.join_operator);
      const operatorName = joinOperator ? Object.keys(joinOperator)[0] : undefined;
      const operatorBody = operatorName ? record(joinOperator?.[operatorName]) : null;
      const onClause = record(operatorBody?.On);
      const condition = onClause ? record(onClause[Object.keys(onClause)[0]]) : null;
      const span = oracleSpan(condition, query.sql);
      stages.push({
        operation: `join:${oracleJoinKind(operatorName)}`,
        sourceObjects: joinedTable ? [joinedTable.name] : null,
        sourceSpan: oracleSpan(joinedTable?.ast, query.sql),
        condition: span ? query.sql.slice(span.start, span.end).trim() : null,
      });
      if (!joinedTable) {
        warnings.push({
          code: 'lifecycle-join-source-unsupported',
          message: 'An Oracle JOIN source could not be represented as a verified table.',
        });
      }
    }
  }
  if (select.selection) {
    const selection = record(select.selection);
    const expression = selection ? record(selection[Object.keys(selection)[0]]) : null;
    const span = oracleSpan(expression, query.sql);
    stages.push({ operation: 'filter', sourceSpan: span });
  }
  if (oracleGroupPresent(select.group_by)) stages.push({ operation: 'group' });
  if (oracleHasAggregate(select.projection)) stages.push({ operation: 'aggregate' });
  if (select.having) stages.push({ operation: 'having' });
  stages.push({ operation: 'projection' });
  stages.push({ operation: 'final-result' });

  return createLifecycleModel({
    sql: query.sql,
    dialect: query.dialect,
    stages: enrichStages(query.sql, stages),
    warnings,
  });
}

function oracleTable(value: unknown): { name: string; ast: object } | null {
  const relation = record(value);
  const table = record(relation?.Table);
  const names = Array.isArray(table?.name) ? table.name : [];
  const parts = names.map((part) => {
    const identifier = record(record(part)?.Identifier);
    return typeof identifier?.value === 'string' ? identifier.value : null;
  });
  if (!table || parts.length === 0 || parts.some((part) => part === null)) return null;
  return { name: parts.join('.'), ast: { name: names } };
}

function oracleJoinKind(operator: string | undefined): string {
  if (!operator) return 'unknown';
  const normalized = operator.replace(/Outer$/, '').toLowerCase();
  return normalized === 'join' ? 'inner' : normalized;
}

function oracleGroupPresent(value: unknown): boolean {
  const group = record(value);
  const expressions = group?.Expressions;
  return (
    Array.isArray(expressions) &&
    expressions.some((items) => Array.isArray(items) && items.length > 0)
  );
}

function oracleContainsKey(value: unknown, key: string, visited = new WeakSet<object>()): boolean {
  if (Array.isArray(value)) return value.some((item) => oracleContainsKey(item, key, visited));
  const object = record(value);
  if (!object || visited.has(object)) return false;
  visited.add(object);
  return (
    key in object || Object.values(object).some((item) => oracleContainsKey(item, key, visited))
  );
}

function oracleHasAggregate(value: unknown, visited = new WeakSet<object>()): boolean {
  if (Array.isArray(value)) return value.some((item) => oracleHasAggregate(item, visited));
  const object = record(value);
  if (!object || visited.has(object)) return false;
  visited.add(object);
  const fn = record(object.Function);
  const names = Array.isArray(fn?.name) ? fn.name : [];
  const isAggregate = names.some((item) => {
    const identifier = record(record(item)?.Identifier);
    return (
      typeof identifier?.value === 'string' &&
      ['AVG', 'COUNT', 'MAX', 'MIN', 'SUM'].includes(identifier.value.toUpperCase())
    );
  });
  return isAggregate || Object.values(object).some((item) => oracleHasAggregate(item, visited));
}

function oracleSpan(value: unknown, sql: string): { start: number; end: number } | null {
  if (/[^\x00-\x7F]/.test(sql)) return null;
  let first: { line: number; column: number } | null = null;
  let last: { line: number; column: number } | null = null;
  const visited = new WeakSet<object>();
  const visit = (item: unknown): void => {
    if (Array.isArray(item)) {
      item.forEach(visit);
      return;
    }
    const object = record(item);
    if (!object || visited.has(object)) return;
    visited.add(object);
    const span = record(object.span);
    const start = record(span?.start);
    const end = record(span?.end);
    if (
      typeof start?.line === 'number' &&
      typeof start.column === 'number' &&
      typeof end?.line === 'number' &&
      typeof end.column === 'number'
    ) {
      const startPosition = { line: start.line, column: start.column };
      const endPosition = { line: end.line, column: end.column };
      if (!first || comparePosition(startPosition, first) < 0) first = startPosition;
      if (!last || comparePosition(endPosition, last) > 0) last = endPosition;
    }
    Object.values(object).forEach(visit);
  };
  visit(value);
  if (!first || !last) return null;
  const start = lineColumnOffset(sql, first);
  const end = lineColumnOffset(sql, last);
  return start !== null && end !== null && end > start ? { start, end } : null;
}

function comparePosition(
  left: { line: number; column: number },
  right: { line: number; column: number }
): number {
  return left.line - right.line || left.column - right.column;
}

function lineColumnOffset(sql: string, position: { line: number; column: number }): number | null {
  if (position.line < 1 || position.column < 1) return null;
  let line = 1;
  let offset = 0;
  while (line < position.line && offset < sql.length) {
    if (sql[offset] === '\n') line += 1;
    offset += 1;
  }
  if (line !== position.line) return null;
  const result = offset + position.column - 1;
  return result <= sql.length ? result : null;
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function identifier(value: unknown): string | null {
  if (typeof value === 'string') return value;
  const object = record(value);
  if (typeof object?.value === 'string') return object.value;
  if (typeof object?.table === 'string') return object.table;
  return null;
}

function isClausePresent(value: unknown): boolean {
  if (value === null || value === undefined || value === false) return false;
  if (Array.isArray(value)) return value.length > 0;
  const object = record(value);
  if (!object) return true;
  if (Array.isArray(object.value)) return object.value.length > 0;
  if (Object.keys(object).every((key) => object[key] === null || object[key] === undefined)) {
    return false;
  }
  return true;
}

function sourceSpan(value: Record<string, unknown> | null): { start: number; end: number } | null {
  const location = record(value?.loc);
  const start = record(location?.start);
  const end = record(location?.end);
  if (typeof start?.offset !== 'number' || typeof end?.offset !== 'number') return null;
  return { start: start.offset, end: end.offset };
}

function containsNode(value: unknown, type: string, visited = new WeakSet<object>()): boolean {
  if (Array.isArray(value)) return value.some((item) => containsNode(item, type, visited));
  const object = record(value);
  if (!object || visited.has(object)) return false;
  visited.add(object);
  return (
    object.type === type || Object.values(object).some((item) => containsNode(item, type, visited))
  );
}

function countNodes(value: unknown, type: string, visited = new WeakSet<object>()): number {
  if (Array.isArray(value)) {
    return value.reduce((count, item) => count + countNodes(item, type, visited), 0);
  }
  const object = record(value);
  if (!object || visited.has(object)) return 0;
  visited.add(object);
  return (
    (object.type === type ? 1 : 0) +
    Object.values(object).reduce<number>(
      (count, item) => count + countNodes(item, type, visited),
      0
    )
  );
}
