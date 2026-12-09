export type LifecycleDialect = 'mysql' | 'postgresql' | 'sqlserver' | 'oracle';

export type LifecycleStatus = 'complete' | 'partial' | 'error';

export interface LifecycleSourceSpan {
  start: number;
  end: number;
}

export interface LifecycleWarning {
  code: string;
  message: string;
  stageId?: string;
}

export interface LifecycleDiagnostic extends LifecycleWarning {
  severity: 'error' | 'warning';
}

export interface NestedLifecycleReference {
  id: string;
  parentLifecycleId: string;
  parentStageId: string;
  depth: number;
}

export interface LifecycleStageInput {
  operation: string;
  condition?: string | null;
  sourceSpan?: LifecycleSourceSpan | null;
  dependencies?: string[];
  sourceObjects?: string[] | null;
  nestedLifecycleId?: string | null;
}

export interface LifecycleStage extends LifecycleStageInput {
  id: string;
  order: number;
  sourceSpan: LifecycleSourceSpan | null;
  condition: string | null;
  dependencies: string[];
  sourceObjects: string[] | null;
  nestedLifecycleId: string | null;
  inputSchema: null;
  outputSchema: null;
}

export interface LifecycleModelInput {
  sql: string;
  dialect: LifecycleDialect;
  stages: LifecycleStageInput[];
  status?: LifecycleStatus;
  warnings?: LifecycleWarning[];
  nestedLifecycles?: NestedLifecycleReference[];
}

export interface LifecycleModel {
  id: string;
  dialect: LifecycleDialect;
  mode: 'logical-simulation';
  status: LifecycleStatus;
  stages: LifecycleStage[];
  warnings: LifecycleWarning[];
  nestedLifecycles: NestedLifecycleReference[];
}

export type LifecycleAnalysisResult =
  | {
      status: 'complete' | 'partial';
      requestId: number;
      model: LifecycleModel;
    }
  | {
      status: 'error';
      requestId: number;
      diagnostics: LifecycleDiagnostic[];
    }
  | {
      status: 'cancelled';
      requestId: number;
    };

export interface LifecycleAnalysisRequest {
  requestId: number;
  sql: string;
  dialect: LifecycleDialect;
  nestingLimit: number;
}

function stableHash(value: string): string {
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    first = Math.imul(first ^ code, 0x01000193);
    second = Math.imul(second ^ code, 0x85ebca6b);
  }
  return `${(first >>> 0).toString(16).padStart(8, '0')}${(second >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

function validSourceSpan(
  sql: string,
  span: LifecycleSourceSpan | null | undefined
): LifecycleSourceSpan | null {
  if (
    !span ||
    !Number.isInteger(span.start) ||
    !Number.isInteger(span.end) ||
    span.start < 0 ||
    span.end <= span.start ||
    span.end > sql.length
  ) {
    return null;
  }
  return span;
}

export function createLifecycleModel(input: LifecycleModelInput): LifecycleModel {
  const status = input.status ?? (input.warnings?.length ? 'partial' : 'complete');
  return {
    id: `lifecycle-${stableHash(`${input.dialect}\0${input.sql}`)}`,
    dialect: input.dialect,
    mode: 'logical-simulation',
    status,
    stages:
      status === 'error'
        ? []
        : input.stages.map((stage, order) => {
            const id = `stage-${stableHash(
              `${input.dialect}\0${input.sql}\0${order}\0${stage.operation}`
            )}`;
            return {
              ...stage,
              id,
              order,
              sourceSpan: validSourceSpan(input.sql, stage.sourceSpan),
              condition: stage.condition ?? null,
              dependencies: stage.dependencies ?? [],
              sourceObjects: stage.sourceObjects ?? null,
              nestedLifecycleId: stage.nestedLifecycleId ?? null,
              inputSchema: null,
              outputSchema: null,
            };
          }),
    warnings: input.warnings ?? [],
    nestedLifecycles: input.nestedLifecycles ?? [],
  };
}
