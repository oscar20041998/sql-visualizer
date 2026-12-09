import type { LifecycleSourceSpan, LifecycleStageInput } from './types';

type ClauseName = 'select' | 'from' | 'where' | 'group' | 'having' | 'order' | 'limit';

interface ClauseRange {
  keywordStart: number;
  bodyStart: number;
  end: number;
}

const CLAUSE_PATTERNS: Array<[ClauseName, RegExp]> = [
  ['select', /\bselect\b/gi],
  ['from', /\bfrom\b/gi],
  ['where', /\bwhere\b/gi],
  ['group', /\bgroup\s+by\b/gi],
  ['having', /\bhaving\b/gi],
  ['order', /\border\s+by\b/gi],
  ['limit', /\blimit\b/gi],
];
const BOUNDARY_PATTERN =
  /\b(?:union|intersect|except|minus|offset|fetch|for\s+update|window|qualify)\b/gi;
const SET_OPERATION_PATTERN = /\b(?:union|intersect|except|minus)\b/i;
const IN_SCOPE_OPERATIONS = new Set([
  'filter',
  'group',
  'aggregate',
  'having',
  'projection',
  'distinct',
  'sort',
  'limit',
]);

/** Replaces comments and quoted text with spaces so keyword scanning keeps original offsets. */
function maskSql(sql: string): string {
  const chars = sql.split('');
  let index = 0;
  const blank = (from: number, to: number) => {
    for (let position = from; position < to; position += 1) {
      if (chars[position] !== '\n') chars[position] = ' ';
    }
  };
  while (index < sql.length) {
    const char = sql[index];
    const next = sql[index + 1];
    if (char === '-' && next === '-') {
      let end = sql.indexOf('\n', index);
      if (end === -1) end = sql.length;
      blank(index, end);
      index = end;
    } else if (char === '/' && next === '*') {
      const close = sql.indexOf('*/', index + 2);
      const end = close === -1 ? sql.length : close + 2;
      blank(index, end);
      index = end;
    } else if (char === "'" || char === '"' || char === '`') {
      let end = index + 1;
      while (end < sql.length) {
        if (sql[end] === char) {
          if (sql[end + 1] === char) {
            end += 2;
            continue;
          }
          break;
        }
        end += 1;
      }
      blank(index, Math.min(end + 1, sql.length));
      index = end + 1;
    } else {
      index += 1;
    }
  }
  return chars.join('');
}

function topLevelMatches(masked: string, depths: number[], pattern: RegExp): RegExpExecArray[] {
  const matches: RegExpExecArray[] = [];
  const regex = new RegExp(pattern.source, pattern.flags);
  let match = regex.exec(masked);
  while (match) {
    if (depths[match.index] === 0) matches.push(match);
    match = regex.exec(masked);
  }
  return matches;
}

function locateClauses(sql: string): Partial<Record<ClauseName, ClauseRange>> | null {
  const masked = maskSql(sql);
  if (SET_OPERATION_PATTERN.test(masked) && topLevelSetOperation(masked)) return null;

  const depths: number[] = [];
  let depth = 0;
  for (const char of masked) {
    if (char === ')') depth = Math.max(0, depth - 1);
    depths.push(depth);
    if (char === '(') depth += 1;
  }

  const found = new Map<ClauseName, RegExpExecArray[]>();
  for (const [name, pattern] of CLAUSE_PATTERNS) {
    found.set(name, topLevelMatches(masked, depths, pattern));
  }
  const boundaries = topLevelMatches(masked, depths, BOUNDARY_PATTERN).map((match) => match.index);
  const starts = [...found.values()]
    .flatMap((matches) => (matches.length === 1 ? [matches[0].index] : []))
    .concat(boundaries);

  const ranges: Partial<Record<ClauseName, ClauseRange>> = {};
  for (const [name, matches] of found) {
    if (matches.length !== 1) continue;
    const match = matches[0];
    const bodyStart = match.index + match[0].length;
    const end = Math.min(masked.length, ...starts.filter((start) => start > match.index));
    ranges[name] = { keywordStart: match.index, bodyStart, end };
  }
  return ranges;
}

function topLevelSetOperation(masked: string): boolean {
  let depth = 0;
  const regex = /\(|\)|\b(?:union|intersect|except|minus)\b/gi;
  let match = regex.exec(masked);
  while (match) {
    if (match[0] === '(') depth += 1;
    else if (match[0] === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0) return true;
    match = regex.exec(masked);
  }
  return false;
}

function trimmedSpan(sql: string, start: number, end: number): LifecycleSourceSpan | null {
  let from = start;
  let to = end;
  while (from < to && /[\s;]/.test(sql[from])) from += 1;
  while (to > from && /[\s;]/.test(sql[to - 1])) to -= 1;
  return to > from ? { start: from, end: to } : null;
}

function firstSourceSpan(
  sql: string,
  masked: string,
  from: ClauseRange
): LifecycleSourceSpan | null {
  const body = masked.slice(from.bodyStart, from.end);
  if (body.trimStart().startsWith('(')) return null;
  let depth = 0;
  let stop = body.length;
  const regex = /\(|\)|,|\b(?:natural|cross|inner|left|right|full|outer|join)\b/gi;
  let match = regex.exec(body);
  while (match) {
    if (match[0] === '(') depth += 1;
    else if (match[0] === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      stop = match.index;
      break;
    }
    match = regex.exec(body);
  }
  return trimmedSpan(sql, from.bodyStart, from.bodyStart + stop);
}

/**
 * Adds clause text, source ranges and tables in scope to stages the parser left empty.
 * Values come from top-level clauses only; ambiguous clauses (set operations, repeated
 * keywords) are skipped so nothing is guessed.
 */
export function enrichStages(sql: string, stages: LifecycleStageInput[]): LifecycleStageInput[] {
  const clauses = locateClauses(sql);
  const masked = maskSql(sql);
  const tablesInScope = [
    ...new Set(
      stages
        .filter((stage) => stage.operation === 'from' || stage.operation.startsWith('join:'))
        .flatMap((stage) => stage.sourceObjects ?? [])
    ),
  ];

  return stages.map((stage) => {
    const enriched: LifecycleStageInput = { ...stage };
    if (IN_SCOPE_OPERATIONS.has(stage.operation) && !stage.sourceObjects && tablesInScope.length) {
      enriched.sourceObjects = tablesInScope;
    }
    if (!clauses) return enriched;

    const textOf = (range: ClauseRange | undefined, withKeyword: boolean) => {
      if (!range) return null;
      return trimmedSpan(sql, withKeyword ? range.keywordStart : range.bodyStart, range.end);
    };
    const setCondition = (span: LifecycleSourceSpan | null) => {
      if (!enriched.condition && span) enriched.condition = sql.slice(span.start, span.end);
    };
    const setSpan = (span: LifecycleSourceSpan | null) => {
      if (!enriched.sourceSpan && span) enriched.sourceSpan = span;
    };

    switch (stage.operation) {
      case 'from':
        if (clauses.from) setSpan(firstSourceSpan(sql, masked, clauses.from));
        break;
      case 'filter':
        setCondition(textOf(clauses.where, false));
        setSpan(textOf(clauses.where, true));
        break;
      case 'group':
        setCondition(textOf(clauses.group, false));
        setSpan(textOf(clauses.group, true));
        break;
      case 'having':
        setCondition(textOf(clauses.having, false));
        setSpan(textOf(clauses.having, true));
        break;
      case 'sort':
        setCondition(textOf(clauses.order, false));
        setSpan(textOf(clauses.order, true));
        break;
      case 'limit':
        setCondition(textOf(clauses.limit, false));
        setSpan(textOf(clauses.limit, true));
        break;
      case 'projection':
        if (clauses.select && clauses.from) {
          const list = trimmedSpan(sql, clauses.select.bodyStart, clauses.from.keywordStart);
          if (list) {
            const prefix = /^(?:distinct|all)\b\s*/i.exec(sql.slice(list.start, list.end));
            const span = prefix ? { start: list.start + prefix[0].length, end: list.end } : list;
            if (span.end > span.start) {
              setCondition(span);
              setSpan(span);
            }
          }
        }
        break;
      default:
        break;
    }
    return enriched;
  });
}
